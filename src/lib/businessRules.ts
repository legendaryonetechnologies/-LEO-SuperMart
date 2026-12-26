import {
  CartLine,
  Product,
  Promotion,
  StockBatch,
  StoreSettings,
} from '@/types/domain';
import { daysUntil, isExpired, roundCurrency } from './utils';

export function computeBatchStatus(
  batch: Pick<StockBatch, 'available' | 'expiryDate' | 'countedQty'>,
  nearExpiryDays = 14
): StockBatch['status'] {
  if (batch.available <= 0) return 'depleted';
  if (batch.countedQty !== undefined && batch.countedQty !== batch.available) {
    return 'variance_review';
  }
  if (batch.expiryDate) {
    if (isExpired(batch.expiryDate)) return 'expired';
    const remaining = daysUntil(batch.expiryDate);
    if (remaining !== null && remaining <= nearExpiryDays) return 'near_expiry';
  }
  return 'healthy';
}

export interface ProductStockSummary {
  productId: string;
  sellableAvailable: number; // excludes expired & archived batches
  expiredQty: number;
  reservedQty: number;
  damagedQty: number;
  totalOnHand: number;
  nearestExpiry?: string;
  hasNearExpiry: boolean;
  hasExpired: boolean;
  activeBatchCount: number;
}

export function getProductStockSummary(
  productId: string,
  batches: StockBatch[],
  nearExpiryDays = 14
): ProductStockSummary {
  const related = batches.filter((b) => b.productId === productId && b.status !== 'archived');
  let sellableAvailable = 0;
  let expiredQty = 0;
  let reservedQty = 0;
  let damagedQty = 0;
  let hasNearExpiry = false;
  let hasExpired = false;
  let nearestExpiry: string | undefined;

  for (const b of related) {
    reservedQty += b.reserved;
    damagedQty += b.damaged;
    const exp = b.expiryDate ? isExpired(b.expiryDate) : false;
    if (exp) {
      expiredQty += b.available;
      if (b.available > 0) hasExpired = true;
    } else {
      sellableAvailable += b.available;
      if (b.expiryDate && b.available > 0) {
        const d = daysUntil(b.expiryDate);
        if (d !== null && d <= nearExpiryDays) hasNearExpiry = true;
        if (!nearestExpiry || b.expiryDate < nearestExpiry) {
          nearestExpiry = b.expiryDate;
        }
      }
    }
  }

  return {
    productId,
    sellableAvailable: roundCurrency(sellableAvailable),
    expiredQty: roundCurrency(expiredQty),
    reservedQty: roundCurrency(reservedQty),
    damagedQty: roundCurrency(damagedQty),
    totalOnHand: roundCurrency(sellableAvailable + expiredQty + reservedQty + damagedQty),
    nearestExpiry,
    hasNearExpiry,
    hasExpired,
    activeBatchCount: related.filter((b) => b.available > 0).length,
  };
}

export function getSellableBatchesFEFO(productId: string, batches: StockBatch[]): StockBatch[] {
  return batches
    .filter(
      (b) =>
        b.productId === productId &&
        b.status !== 'archived' &&
        b.available > 0 &&
        !(b.expiryDate && isExpired(b.expiryDate))
    )
    .sort((a, b) => {
      if (a.expiryDate && b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
      if (a.expiryDate) return -1;
      if (b.expiryDate) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
}

export function isPromotionCurrentlyValid(promo: Promotion, nowDate = new Date()): boolean {
  if (promo.status === 'archived' || promo.status === 'paused' || promo.status === 'draft') {
    return false;
  }
  const today = nowDate.toISOString().slice(0, 10);
  return promo.startDate <= today && promo.endDate >= today;
}

export interface PromoEvaluationResult {
  applicablePromos: Promotion[];
  appliedPromos: Promotion[];
  skippedPromos: { promo: Promotion; reason: string }[];
  lineDiscounts: Record<string, { amount: number; promoIds: string[] }>;
  totalDiscount: number;
  pointsMultiplier: number;
}

export function evaluateCartPromotions(
  lines: { productId: string; qty: number; unitPrice: number; category: string }[],
  promotions: Promotion[],
  nowDate = new Date()
): PromoEvaluationResult {
  const validPromos = promotions
    .filter((p) => isPromotionCurrentlyValid(p, nowDate))
    .sort((a, b) => b.priority - a.priority);

  const lineSubtotals = lines.map((l) => roundCurrency(l.qty * l.unitPrice));
  const cartTotal = roundCurrency(lineSubtotals.reduce((sum, v) => sum + v, 0));
  const totalQty = lines.reduce((sum, l) => sum + l.qty, 0);

  const eligibleCandidates: {
    promo: Promotion;
    discount: number;
    perLine: Record<string, number>;
  }[] = [];
  const skippedPromos: { promo: Promotion; reason: string }[] = [];

  for (const promo of validPromos) {
    const matchedLines = lines.filter((l) => {
      if (promo.eligibleScope === 'all') return true;
      if (promo.eligibleScope === 'category') return promo.eligibleCategories.includes(l.category);
      return promo.eligibleProductIds.includes(l.productId);
    });

    if (matchedLines.length === 0) {
      skippedPromos.push({ promo, reason: 'No eligible items in cart' });
      continue;
    }

    const matchedSpend = roundCurrency(
      matchedLines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0)
    );
    const matchedQty = matchedLines.reduce((sum, l) => sum + l.qty, 0);

    if (promo.minQty > 0 && matchedQty < promo.minQty) {
      skippedPromos.push({
        promo,
        reason: `Requires min qty ${promo.minQty} (current ${roundCurrency(matchedQty)})`,
      });
      continue;
    }
    if (promo.minSpend > 0 && (promo.eligibleScope === 'all' ? cartTotal : matchedSpend) < promo.minSpend) {
      skippedPromos.push({
        promo,
        reason: `Requires min spend ₹${promo.minSpend}`,
      });
      continue;
    }

    const perLine: Record<string, number> = {};
    let discount = 0;

    if (promo.type === 'percentage') {
      for (const l of matchedLines) {
        const lineAmt = roundCurrency(l.qty * l.unitPrice * (promo.discountValue / 100));
        perLine[l.productId] = roundCurrency((perLine[l.productId] ?? 0) + lineAmt);
        discount += lineAmt;
      }
    } else if (promo.type === 'flat_off') {
      discount = Math.min(promo.discountValue, matchedSpend);
      for (const l of matchedLines) {
        const share = matchedSpend > 0 ? (l.qty * l.unitPrice) / matchedSpend : 0;
        const lineAmt = roundCurrency(discount * share);
        perLine[l.productId] = roundCurrency((perLine[l.productId] ?? 0) + lineAmt);
      }
    } else if (promo.type === 'bogo') {
      for (const l of matchedLines) {
        const freeQty = Math.floor(l.qty / 2);
        const lineAmt = roundCurrency(freeQty * l.unitPrice);
        if (lineAmt > 0) {
          perLine[l.productId] = roundCurrency((perLine[l.productId] ?? 0) + lineAmt);
          discount += lineAmt;
        }
      }
      if (discount === 0) {
        skippedPromos.push({ promo, reason: 'Add at least 2 units for Buy 1 Get 1' });
        continue;
      }
    } else if (promo.type === 'bundle_price') {
      if (matchedQty >= promo.minQty && promo.discountValue > 0 && matchedSpend > promo.discountValue) {
        discount = roundCurrency(Math.min(matchedSpend * 0.5, promo.discountValue));
        for (const l of matchedLines) {
          const share = matchedSpend > 0 ? (l.qty * l.unitPrice) / matchedSpend : 0;
          perLine[l.productId] = roundCurrency((perLine[l.productId] ?? 0) + discount * share);
        }
      }
    }

    if (discount > 0 || promo.pointsMultiplier > 1) {
      eligibleCandidates.push({
        promo,
        discount: roundCurrency(discount),
        perLine,
      });
    }
  }

  // Stacking rules: if any exclusive wins with highest discount, apply only it; otherwise stack stackable promos
  const exclusives = eligibleCandidates.filter((c) => c.promo.stackingPolicy === 'exclusive');
  const stackables = eligibleCandidates.filter((c) => c.promo.stackingPolicy !== 'exclusive');
  const stackTotal = roundCurrency(stackables.reduce((s, c) => s + c.discount, 0));
  const bestExclusive = exclusives.sort((a, b) => b.discount - a.discount)[0];

  let applied = stackables;
  if (bestExclusive && bestExclusive.discount >= stackTotal) {
    applied = [bestExclusive];
    for (const st of stackables) {
      skippedPromos.push({
        promo: st.promo,
        reason: `Superseded by exclusive promo ${bestExclusive.promo.code}`,
      });
    }
  } else if (bestExclusive) {
    skippedPromos.push({
      promo: bestExclusive.promo,
      reason: `Stackable combination yielded higher savings (₹${stackTotal.toFixed(2)})`,
    });
  }

  const lineDiscounts: Record<string, { amount: number; promoIds: string[] }> = {};
  let totalDiscount = 0;
  let pointsMultiplier = 1;

  for (const item of applied) {
    totalDiscount += item.discount;
    if (item.promo.pointsMultiplier > pointsMultiplier) {
      pointsMultiplier = item.promo.pointsMultiplier;
    }
    for (const [productId, amt] of Object.entries(item.perLine)) {
      if (!lineDiscounts[productId]) {
        lineDiscounts[productId] = { amount: 0, promoIds: [] };
      }
      lineDiscounts[productId].amount = roundCurrency(lineDiscounts[productId].amount + amt);
      if (!lineDiscounts[productId].promoIds.includes(item.promo.id)) {
        lineDiscounts[productId].promoIds.push(item.promo.id);
      }
    }
  }

  // Cap discount at cart subtotal
  totalDiscount = roundCurrency(Math.min(totalDiscount, totalQty > 0 ? cartTotal : 0));

  return {
    applicablePromos: eligibleCandidates.map((c) => c.promo),
    appliedPromos: applied.map((c) => c.promo),
    skippedPromos,
    lineDiscounts,
    totalDiscount,
    pointsMultiplier,
  };
}

export function calculateCartLine(
  product: Product,
  qty: number,
  discountAmount: number,
  appliedPromoIds: string[],
  taxInclusive: boolean,
  batchId?: string
): CartLine {
  const safeQty = Math.max(0, qty);
  const gross = roundCurrency(safeQty * product.price);
  const safeDiscount = roundCurrency(Math.min(Math.max(0, discountAmount), gross));
  const net = roundCurrency(gross - safeDiscount);

  let lineSubtotal = net;
  let lineTax = 0;
  let lineTotal = net;

  if (taxInclusive) {
    const base = roundCurrency(net / (1 + product.taxClass / 100));
    lineTax = roundCurrency(net - base);
    lineSubtotal = base;
    lineTotal = net;
  } else {
    lineTax = roundCurrency(net * (product.taxClass / 100));
    lineSubtotal = net;
    lineTotal = roundCurrency(net + lineTax);
  }

  return {
    id: `CL-${product.id}`,
    productId: product.id,
    batchId,
    sku: product.sku,
    barcode: product.barcode,
    name: product.name,
    packUnit: product.packUnit,
    isWeighted: product.isWeighted,
    qty: product.isWeighted ? Math.round(safeQty * 1000) / 1000 : Math.round(safeQty),
    unitPrice: product.price,
    taxRate: product.taxClass,
    discountAmount: safeDiscount,
    appliedPromoIds,
    lineSubtotal,
    lineTax,
    lineTotal,
    returnedQty: 0,
  };
}

export function calculateEarnedPoints(
  grandTotal: number,
  pointsMultiplier: number,
  settings: StoreSettings
): number {
  if (grandTotal <= 0 || settings.pointsPerHundredInr <= 0) return 0;
  return Math.floor((grandTotal / 100) * settings.pointsPerHundredInr * pointsMultiplier);
}
