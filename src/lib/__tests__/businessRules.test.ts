import { describe, it, expect } from 'vitest';
import {
  calculateCartLine,
  evaluateCartPromotions,
  getProductStockSummary,
  getSellableBatchesFEFO,
} from '../businessRules';
import { createSeedData } from '@/data/seedData';

describe('LEO SuperMart business rules', () => {
  it('excludes expired batches from sellable stock and FEFO selection', () => {
    const seed = createSeedData();
    // PRD-002 has an expired batch (STK-003, qty 7) and a valid near-expiry batch (STK-004, qty 42)
    const summary = getProductStockSummary('PRD-002', seed.stockBatches, 14);
    expect(summary.expiredQty).toBe(7);
    expect(summary.sellableAvailable).toBe(42);
    expect(summary.hasExpired).toBe(true);

    const fefo = getSellableBatchesFEFO('PRD-002', seed.stockBatches);
    expect(fefo.some((b) => b.id === 'STK-003')).toBe(false);
    expect(fefo[0]?.id).toBe('STK-004');
  });

  it('evaluates stackable promotions and respects exclusive best-value rules', () => {
    const seed = createSeedData();
    // Fresh Produce 10% (FRESH10) on 3kg tomatoes (₹144) should apply
    const freshEval = evaluateCartPromotions(
      [{ productId: 'PRD-003', qty: 3, unitPrice: 48, category: 'Fresh Produce' }],
      seed.promotions
    );
    expect(freshEval.appliedPromos.some((p) => p.code === 'FRESH10')).toBe(true);
    expect(freshEval.totalDiscount).toBeCloseTo(14.4, 2);

    // Big basket >= ₹750 with 3+ units should prefer exclusive PONGAL75 (₹75 flat)
    const bigEval = evaluateCartPromotions(
      [
        { productId: 'PRD-005', qty: 2, unitPrice: 345, category: 'Staples & Grains' },
        { productId: 'PRD-006', qty: 1, unitPrice: 385, category: 'Staples & Grains' },
      ],
      seed.promotions
    );
    expect(bigEval.appliedPromos.some((p) => p.code === 'PONGAL75')).toBe(true);
    expect(bigEval.totalDiscount).toBe(75);
  });

  it('calculates tax-inclusive cart lines accurately', () => {
    const seed = createSeedData();
    const product = seed.products.find((p) => p.id === 'PRD-005')!; // ₹345, 5% GST
    const line = calculateCartLine(product, 2, 0, [], true);
    expect(line.lineTotal).toBe(690);
    expect(line.lineSubtotal).toBeCloseTo(657.14, 2);
    expect(line.lineTax).toBeCloseTo(32.86, 2);
  });

  it('caps discount at line gross total and prevents negative net totals', () => {
    const seed = createSeedData();
    const product = seed.products[0];
    const line = calculateCartLine(product, 1, 9999, [], true);
    expect(line.lineTotal).toBe(0);
    expect(line.lineTax).toBe(0);
  });
});
