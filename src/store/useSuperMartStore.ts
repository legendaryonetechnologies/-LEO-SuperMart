import { create } from 'zustand';
import {
  ActivityLog,
  AppNotification,
  CartLine,
  CheckoutSale,
  CustomerReturn,
  LoyaltyMember,
  PaymentMethod,
  Product,
  Promotion,
  PurchaseOrder,
  RegisterShift,
  ReturnCondition,
  RoleId,
  StockBatch,
  StockLocationType,
  StockMovement,
  StoreSettings,
  SuperMartData,
  Supplier,
} from '@/types/domain';
import { createSeedData } from '@/data/seedData';
import { ROLES } from '@/data/roles';
import {
  calculateEarnedPoints,
  computeBatchStatus,
  getSellableBatchesFEFO,
} from '@/lib/businessRules';
import { generateId, generateRef, isExpired, nowIso, roundCurrency, todayIsoDate } from '@/lib/utils';

const STORAGE_KEY = 'leo-supermart-data-v1';
const ROLE_KEY = 'leo-supermart-role-v1';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}

function loadInitialData(): SuperMartData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SuperMartData;
      if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.products) && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed data on parse errors
  }
  const seed = createSeedData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // ignore storage quota errors in restricted environments
  }
  return seed;
}

function saveData(data: SuperMartData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function loadInitialRole(): RoleId {
  try {
    const r = localStorage.getItem(ROLE_KEY) as RoleId | null;
    if (r && ROLES[r]) return r;
  } catch {
    // ignore
  }
  return 'store_owner';
}

function applyTheme(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

function makeLog(
  role: RoleId,
  module: ActivityLog['module'],
  action: string,
  summary: string,
  entityRef?: string,
  entityId?: string
): ActivityLog {
  return {
    id: generateId('ACT'),
    timestamp: nowIso(),
    actor: ROLES[role].staffName,
    role,
    module,
    action,
    entityRef,
    entityId,
    summary,
  };
}

function makeNotif(
  title: string,
  message: string,
  severity: AppNotification['severity'],
  link?: string
): AppNotification {
  return {
    id: generateId('NTF'),
    title,
    message,
    severity,
    link,
    read: false,
    createdAt: nowIso(),
  };
}

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface SuperMartStore extends SuperMartData {
  activeRole: RoleId;
  activeCounter: number;
  toasts: ToastItem[];
  setRole: (role: RoleId) => void;
  setActiveCounter: (counter: number) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Products
  saveProduct: (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'revision' | 'isArchived'>, existingId?: string) => ActionResult<Product>;
  toggleArchiveProduct: (id: string) => ActionResult;
  duplicateProduct: (id: string) => ActionResult<Product>;

  // Stock
  addStockBatch: (input: {
    productId: string;
    location: string;
    locationType: StockLocationType;
    batchCode: string;
    expiryDate?: string;
    qty: number;
    unitCostSnapshot: number;
    reason: string;
  }) => ActionResult<StockBatch>;
  transferOrReplenishStock: (input: {
    batchId: string;
    qty: number;
    toLocation: string;
    toLocationType: StockLocationType;
    movementType: 'transfer' | 'replenish' | 'spoilage';
    reason: string;
  }) => ActionResult;
  recordPhysicalCount: (batchId: string, countedQty: number, reason: string) => ActionResult;
  approveStockVariance: (batchId: string, approve: boolean) => ActionResult;

  // POS & Sales
  completeSale: (input: {
    counterNo: number;
    lines: CartLine[];
    subtotal: number;
    discountTotal: number;
    taxTotal: number;
    grandTotal: number;
    paymentMethod: PaymentMethod;
    amountTendered: number;
    customerId?: string;
    pointsRedeemed: number;
    pointsMultiplier: number;
    appliedPromoIds: string[];
    holdNote?: string;
    asHold?: boolean;
    resumedSaleId?: string;
  }) => ActionResult<CheckoutSale>;
  voidSale: (saleId: string, reason: string) => ActionResult;
  deleteHeldCart: (saleId: string) => ActionResult;

  // Promotions & Loyalty
  savePromotion: (input: Omit<Promotion, 'id' | 'createdAt' | 'updatedAt' | 'redemptionCount' | 'totalDiscountGiven'>, existingId?: string) => ActionResult<Promotion>;
  togglePromotionStatus: (id: string, status: Promotion['status']) => ActionResult;
  addLoyaltyMember: (input: Pick<LoyaltyMember, 'name' | 'phone' | 'tier'>) => ActionResult<LoyaltyMember>;

  // Purchases & Suppliers
  saveSupplier: (input: Omit<Supplier, 'id' | 'createdAt' | 'balancePayable'>, existingId?: string) => ActionResult<Supplier>;
  savePurchaseOrder: (input: {
    supplierId: string;
    orderDate: string;
    dueDate: string;
    invoiceNo?: string;
    notes?: string;
    lines: { productId: string; orderedQty: number; unitCostSnapshot: number; taxRate: Product['taxClass'] }[];
    status?: PurchaseOrder['status'];
  }, existingId?: string) => ActionResult<PurchaseOrder>;
  updatePurchaseOrderStatus: (poId: string, status: PurchaseOrder['status']) => ActionResult;
  receivePurchaseOrder: (poId: string, invoiceNo: string, batchInputs: { lineId: string; receiveQty: number; batchCode: string; expiryDate?: string }[]) => ActionResult;
  recordSupplierPayment: (input: {
    supplierId: string;
    purchaseOrderId?: string;
    amount: number;
    method: 'bank_transfer_demo' | 'cheque_demo' | 'cash_demo';
    referenceNote: string;
  }) => ActionResult;

  // Returns & Register Close
  createReturn: (input: {
    saleId: string;
    productId: string;
    qty: number;
    reason: string;
    condition: ReturnCondition;
  }) => ActionResult<CustomerReturn>;
  processReturn: (returnId: string, approve: boolean, disposition?: CustomerReturn['disposition'], rejectionReason?: string) => ActionResult;
  openRegisterShift: (counterNo: number, openingCash: number) => ActionResult<RegisterShift>;
  closeRegisterShift: (shiftId: string, countedCash: number, varianceNote?: string) => ActionResult;
  approveShiftReview: (shiftId: string, note?: string) => ActionResult;

  // Settings & Data Management
  updateSettings: (partial: Partial<StoreSettings>) => void;
  toggleTheme: () => void;
  importBackupJson: (jsonString: string) => ActionResult;
  resetDemoData: () => void;
}

const initialData = loadInitialData();
const initialRole = loadInitialRole();
applyTheme(initialData.settings.theme);

export const useSuperMartStore = create<SuperMartStore>((set, get) => {
  const commit = (updater: (state: SuperMartData) => Partial<SuperMartData>) => {
    set((state) => {
      const nextSlice = updater(state);
      const merged: SuperMartData = {
        schemaVersion: nextSlice.schemaVersion ?? state.schemaVersion,
        products: nextSlice.products ?? state.products,
        stockBatches: nextSlice.stockBatches ?? state.stockBatches,
        stockMovements: nextSlice.stockMovements ?? state.stockMovements,
        sales: nextSlice.sales ?? state.sales,
        loyaltyMembers: nextSlice.loyaltyMembers ?? state.loyaltyMembers,
        loyaltyTransactions: nextSlice.loyaltyTransactions ?? state.loyaltyTransactions,
        promotions: nextSlice.promotions ?? state.promotions,
        suppliers: nextSlice.suppliers ?? state.suppliers,
        purchaseOrders: nextSlice.purchaseOrders ?? state.purchaseOrders,
        supplierPayments: nextSlice.supplierPayments ?? state.supplierPayments,
        returns: nextSlice.returns ?? state.returns,
        registerShifts: nextSlice.registerShifts ?? state.registerShifts,
        activityLogs: nextSlice.activityLogs ?? state.activityLogs,
        notifications: nextSlice.notifications ?? state.notifications,
        settings: nextSlice.settings ?? state.settings,
        sequences: nextSlice.sequences ?? state.sequences,
      };
      saveData(merged);
      return nextSlice;
    });
  };

  return {
    ...initialData,
    activeRole: initialRole,
    activeCounter: 1,
    toasts: [],

    setRole: (role) => {
      try {
        localStorage.setItem(ROLE_KEY, role);
      } catch {
        // ignore
      }
      set({ activeRole: role });
      get().pushToast({
        title: `Switched role to ${ROLES[role].label}`,
        description: `Viewing as ${ROLES[role].staffName} (simulated frontend access control)`,
        variant: 'info',
      });
    },

    setActiveCounter: (counter) => set({ activeCounter: counter }),

    pushToast: (toast) => {
      const id = generateId('TST');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    markNotificationRead: (id) => {
      commit((s) => ({
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },

    markAllNotificationsRead: () => {
      commit((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      }));
    },

    // --- PRODUCTS ---
    saveProduct: (input, existingId) => {
      const state = get();
      if (!input.sku.trim() || !input.barcode.trim() || !input.name.trim()) {
        return { ok: false, error: 'SKU, Barcode, and Product Name are required.' };
      }
      if (input.price < 0 || input.costPrice < 0 || input.reorderPoint < 0) {
        return { ok: false, error: 'Prices and reorder point must be non-negative.' };
      }
      const dupSku = state.products.find(
        (p) => p.sku.toLowerCase() === input.sku.trim().toLowerCase() && p.id !== existingId
      );
      if (dupSku) return { ok: false, error: `SKU "${input.sku}" already exists.` };
      const dupBarcode = state.products.find(
        (p) => p.barcode.trim() === input.barcode.trim() && p.id !== existingId
      );
      if (dupBarcode) return { ok: false, error: `Barcode "${input.barcode}" is already assigned to ${dupBarcode.name}.` };

      const ts = nowIso();
      if (existingId) {
        let updated: Product | undefined;
        commit((s) => {
          const products = s.products.map((p) => {
            if (p.id !== existingId) return p;
            updated = {
              ...p,
              ...input,
              sku: input.sku.trim().toUpperCase(),
              barcode: input.barcode.trim(),
              name: input.name.trim(),
              updatedAt: ts,
              revision: p.revision + 1,
            };
            return updated;
          });
          return {
            products,
            activityLogs: [
              makeLog(state.activeRole, 'products', 'PRODUCT_UPDATED', `Updated SKU ${input.sku.toUpperCase()} (${input.name})`, input.sku.toUpperCase(), existingId),
              ...s.activityLogs,
            ].slice(0, 120),
          };
        });
        return { ok: true, data: updated };
      }

      const newProduct: Product = {
        ...input,
        id: generateId('PRD'),
        sku: input.sku.trim().toUpperCase(),
        barcode: input.barcode.trim(),
        name: input.name.trim(),
        createdAt: ts,
        updatedAt: ts,
        revision: 1,
        isArchived: false,
      };
      commit((s) => ({
        products: [newProduct, ...s.products],
        activityLogs: [
          makeLog(state.activeRole, 'products', 'PRODUCT_CREATED', `Created SKU ${newProduct.sku} (${newProduct.name})`, newProduct.sku, newProduct.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: newProduct };
    },

    toggleArchiveProduct: (id) => {
      const state = get();
      const target = state.products.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Product not found.' };
      const archiving = !target.isArchived;
      commit((s) => ({
        products: s.products.map((p) =>
          p.id === id
            ? {
                ...p,
                isArchived: archiving,
                status: archiving ? 'archived' : 'active',
                updatedAt: nowIso(),
              }
            : p
        ),
        activityLogs: [
          makeLog(state.activeRole, 'products', archiving ? 'PRODUCT_ARCHIVED' : 'PRODUCT_RESTORED', `${archiving ? 'Archived' : 'Restored'} ${target.sku} (${target.name})`, target.sku, id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    duplicateProduct: (id) => {
      const state = get();
      const target = state.products.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Product not found.' };
      const suffix = Math.floor(100 + Math.random() * 899);
      const copy: Product = {
        ...target,
        id: generateId('PRD'),
        sku: `${target.sku}-${suffix}`,
        barcode: `${target.barcode.slice(0, 10)}${suffix}`,
        name: `${target.name} (Copy)`,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        revision: 1,
        isArchived: false,
        status: 'active',
      };
      commit((s) => ({
        products: [copy, ...s.products],
        activityLogs: [
          makeLog(state.activeRole, 'products', 'PRODUCT_DUPLICATED', `Duplicated ${target.sku} as ${copy.sku}`, copy.sku, copy.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: copy };
    },

    // --- STOCK ---
    addStockBatch: (input) => {
      const state = get();
      const product = state.products.find((p) => p.id === input.productId);
      if (!product) return { ok: false, error: 'Selected SKU does not exist.' };
      if (input.qty <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };
      if (!input.batchCode.trim()) return { ok: false, error: 'Batch code is required.' };

      const batchSeq = state.sequences.batch;
      const movSeq = state.sequences.movement;
      const batchRef = generateRef(state.settings.batchPrefix, batchSeq);
      const movRef = generateRef('MOV', movSeq);
      const status = computeBatchStatus(
        { available: input.qty, expiryDate: input.expiryDate },
        state.settings.nearExpiryAlertDays
      );

      const newBatch: StockBatch = {
        id: generateId('STK'),
        refNo: batchRef,
        productId: input.productId,
        location: input.location,
        locationType: input.locationType,
        batchCode: input.batchCode.trim().toUpperCase(),
        expiryDate: input.expiryDate || undefined,
        available: roundCurrency(input.qty),
        reserved: 0,
        damaged: 0,
        unitCostSnapshot: roundCurrency(input.unitCostSnapshot),
        status,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      const movement: StockMovement = {
        id: generateId('MOV'),
        refNo: movRef,
        productId: input.productId,
        batchId: newBatch.id,
        type: 'receive',
        qtyDelta: roundCurrency(input.qty),
        toLocation: input.location,
        reason: input.reason || 'Manual stock receipt',
        performedBy: ROLES[state.activeRole].staffName,
        createdAt: nowIso(),
      };

      commit((s) => ({
        stockBatches: [newBatch, ...s.stockBatches],
        stockMovements: [movement, ...s.stockMovements],
        sequences: { ...s.sequences, batch: batchSeq + 1, movement: movSeq + 1 },
        activityLogs: [
          makeLog(state.activeRole, 'stock', 'BATCH_RECEIVED', `Received ${input.qty} ${product.packUnit} of ${product.sku} into ${input.location}`, batchRef, newBatch.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: newBatch };
    },

    transferOrReplenishStock: (input) => {
      const state = get();
      const batch = state.stockBatches.find((b) => b.id === input.batchId);
      if (!batch) return { ok: false, error: 'Batch not found.' };
      if (input.qty <= 0) return { ok: false, error: 'Quantity must be positive.' };
      if (input.qty > batch.available) {
        return { ok: false, error: `Insufficient available qty (${batch.available}) in batch ${batch.batchCode}.` };
      }

      const movSeq = state.sequences.movement;
      const movRef = generateRef('MOV', movSeq);
      const batchSeq = state.sequences.batch;

      commit((s) => {
        let updatedBatches = s.stockBatches;
        if (input.movementType === 'spoilage') {
          updatedBatches = s.stockBatches.map((b) => {
            if (b.id !== batch.id) return b;
            const nextAvail = roundCurrency(b.available - input.qty);
            return {
              ...b,
              available: nextAvail,
              damaged: roundCurrency(b.damaged + input.qty),
              status: computeBatchStatus({ available: nextAvail, expiryDate: b.expiryDate, countedQty: b.countedQty }, s.settings.nearExpiryAlertDays),
              updatedAt: nowIso(),
            };
          });
        } else {
          // Move qty into a new or matching destination batch row
          const existingDest = s.stockBatches.find(
            (b) =>
              b.productId === batch.productId &&
              b.batchCode === batch.batchCode &&
              b.location === input.toLocation &&
              b.id !== batch.id
          );
          updatedBatches = s.stockBatches.map((b) => {
            if (b.id === batch.id) {
              const nextAvail = roundCurrency(b.available - input.qty);
              return {
                ...b,
                available: nextAvail,
                status: computeBatchStatus({ available: nextAvail, expiryDate: b.expiryDate, countedQty: b.countedQty }, s.settings.nearExpiryAlertDays),
                updatedAt: nowIso(),
              };
            }
            if (existingDest && b.id === existingDest.id) {
              const nextAvail = roundCurrency(b.available + input.qty);
              return {
                ...b,
                available: nextAvail,
                status: computeBatchStatus({ available: nextAvail, expiryDate: b.expiryDate }, s.settings.nearExpiryAlertDays),
                updatedAt: nowIso(),
              };
            }
            return b;
          });
          if (!existingDest) {
            const newBatch: StockBatch = {
              ...batch,
              id: generateId('STK'),
              refNo: generateRef(s.settings.batchPrefix, batchSeq),
              location: input.toLocation,
              locationType: input.toLocationType,
              available: roundCurrency(input.qty),
              reserved: 0,
              damaged: 0,
              countedQty: undefined,
              variance: undefined,
              status: computeBatchStatus({ available: input.qty, expiryDate: batch.expiryDate }, s.settings.nearExpiryAlertDays),
              createdAt: nowIso(),
              updatedAt: nowIso(),
            };
            updatedBatches = [newBatch, ...updatedBatches];
          }
        }

        const movement: StockMovement = {
          id: generateId('MOV'),
          refNo: movRef,
          productId: batch.productId,
          batchId: batch.id,
          type: input.movementType,
          qtyDelta: input.movementType === 'spoilage' ? -roundCurrency(input.qty) : roundCurrency(input.qty),
          fromLocation: batch.location,
          toLocation: input.toLocation,
          reason: input.reason,
          performedBy: ROLES[state.activeRole].staffName,
          createdAt: nowIso(),
        };

        return {
          stockBatches: updatedBatches,
          stockMovements: [movement, ...s.stockMovements],
          sequences: {
            ...s.sequences,
            movement: movSeq + 1,
            batch: input.movementType !== 'spoilage' ? batchSeq + 1 : batchSeq,
          },
          activityLogs: [
            makeLog(
              state.activeRole,
              'stock',
              input.movementType.toUpperCase(),
              `${input.movementType === 'spoilage' ? 'Wrote off' : 'Moved'} ${input.qty} of batch ${batch.batchCode} (${input.toLocation})`,
              batch.refNo,
              batch.id
            ),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });
      return { ok: true };
    },

    recordPhysicalCount: (batchId, countedQty, reason) => {
      const state = get();
      if (countedQty < 0) return { ok: false, error: 'Counted qty cannot be negative.' };
      const batch = state.stockBatches.find((b) => b.id === batchId);
      if (!batch) return { ok: false, error: 'Batch not found.' };
      const variance = roundCurrency(countedQty - batch.available);

      commit((s) => ({
        stockBatches: s.stockBatches.map((b) =>
          b.id === batchId
            ? {
                ...b,
                countedQty: roundCurrency(countedQty),
                variance,
                status: variance === 0 ? computeBatchStatus({ available: b.available, expiryDate: b.expiryDate }, s.settings.nearExpiryAlertDays) : 'variance_review',
                updatedAt: nowIso(),
              }
            : b
        ),
        notifications:
          variance !== 0
            ? [
                makeNotif(
                  'Stock Count Variance Flagged',
                  `Batch ${batch.batchCode} recorded variance of ${variance > 0 ? '+' : ''}${variance} (${reason}).`,
                  'warning',
                  '/stock'
                ),
                ...s.notifications,
              ]
            : s.notifications,
        activityLogs: [
          makeLog(state.activeRole, 'stock', 'PHYSICAL_COUNT', `Counted ${countedQty} (variance ${variance > 0 ? '+' : ''}${variance}) for ${batch.batchCode}`, batch.refNo, batchId),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    approveStockVariance: (batchId, approve) => {
      const state = get();
      const batch = state.stockBatches.find((b) => b.id === batchId);
      if (!batch || batch.countedQty === undefined) return { ok: false, error: 'No pending count variance.' };
      const movSeq = state.sequences.movement;
      const variance = roundCurrency(batch.countedQty - batch.available);

      commit((s) => {
        const updatedBatches = s.stockBatches.map((b) => {
          if (b.id !== batchId) return b;
          const nextAvail = approve ? roundCurrency(b.countedQty ?? b.available) : b.available;
          return {
            ...b,
            available: nextAvail,
            countedQty: undefined,
            variance: undefined,
            status: computeBatchStatus({ available: nextAvail, expiryDate: b.expiryDate }, s.settings.nearExpiryAlertDays),
            updatedAt: nowIso(),
          };
        });
        const movements = approve
          ? [
              {
                id: generateId('MOV'),
                refNo: generateRef('MOV', movSeq),
                productId: batch.productId,
                batchId: batch.id,
                type: 'count_adjustment' as const,
                qtyDelta: variance,
                fromLocation: batch.location,
                reason: 'Supervisor-approved physical count variance',
                performedBy: ROLES[state.activeRole].staffName,
                createdAt: nowIso(),
              },
              ...s.stockMovements,
            ]
          : s.stockMovements;
        return {
          stockBatches: updatedBatches,
          stockMovements: movements,
          sequences: { ...s.sequences, movement: approve ? movSeq + 1 : movSeq },
          activityLogs: [
            makeLog(state.activeRole, 'stock', approve ? 'VARIANCE_APPROVED' : 'VARIANCE_REJECTED', `${approve ? 'Approved' : 'Rejected'} count variance (${variance}) on ${batch.batchCode}`, batch.refNo, batchId),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });
      return { ok: true };
    },

    // --- POS CHECKOUT ---
    completeSale: (input) => {
      const state = get();
      if (input.lines.length === 0) {
        return { ok: false, error: 'Cart is empty. Scan or add at least one product.' };
      }

      // If posting (not holding), verify FEFO sellable stock (excluding expired batches!)
      const batchDeductions: { batchId: string; productId: string; qty: number; location: string }[] = [];
      if (!input.asHold) {
        for (const line of input.lines) {
          const sellable = getSellableBatchesFEFO(line.productId, state.stockBatches);
          const totalSellable = roundCurrency(sellable.reduce((sum, b) => sum + b.available, 0));
          if (line.qty > totalSellable) {
            return {
              ok: false,
              error: `Insufficient non-expired stock for ${line.name} (Requested ${line.qty}, Sellable ${totalSellable}). Expired batches are automatically blocked.`,
            };
          }
          let remaining = line.qty;
          for (const b of sellable) {
            if (remaining <= 0) break;
            const take = Math.min(b.available, remaining);
            batchDeductions.push({ batchId: b.id, productId: line.productId, qty: roundCurrency(take), location: b.location });
            remaining = roundCurrency(remaining - take);
          }
        }
        if (input.paymentMethod === 'cash' && input.amountTendered < input.grandTotal) {
          return { ok: false, error: `Amount tendered (₹${input.amountTendered.toFixed(2)}) is less than total (₹${input.grandTotal.toFixed(2)}).` };
        }
      }

      const member = input.customerId ? state.loyaltyMembers.find((m) => m.id === input.customerId) : undefined;
      if (!input.asHold && input.pointsRedeemed > 0) {
        if (!member) return { ok: false, error: 'Select a loyalty member to redeem points.' };
        if (input.pointsRedeemed > member.pointsBalance) {
          return { ok: false, error: `Insufficient loyalty points (Available ${member.pointsBalance}).` };
        }
      }

      const rcpSeq = state.sequences.receipt;
      const receiptNo = input.asHold
        ? `HOLD-${rcpSeq}`
        : generateRef(state.settings.receiptPrefix, rcpSeq);
      const earned = !input.asHold && member
        ? calculateEarnedPoints(input.grandTotal, input.pointsMultiplier, state.settings)
        : 0;
      const openShift = state.registerShifts.find((sh) => sh.counterNo === input.counterNo && sh.status === 'open');
      const changeDue = !input.asHold && input.paymentMethod === 'cash'
        ? roundCurrency(Math.max(0, input.amountTendered - input.grandTotal))
        : 0;

      const sale: CheckoutSale = {
        id: generateId('SAL'),
        receiptNo,
        counterNo: input.counterNo,
        cashierName: ROLES[state.activeRole].staffName,
        cashierRole: state.activeRole,
        shiftId: openShift?.id,
        customerId: member?.id,
        customerName: member?.name,
        lines: input.lines.map((l, idx) => ({
          ...l,
          batchId: batchDeductions.find((d) => d.productId === l.productId)?.batchId,
          id: `CL-${rcpSeq}-${idx + 1}`,
          returnedQty: 0,
        })),
        subtotal: roundCurrency(input.subtotal),
        discountTotal: roundCurrency(input.discountTotal),
        taxTotal: roundCurrency(input.taxTotal),
        grandTotal: roundCurrency(input.grandTotal),
        roundingAdjustment: 0,
        paymentMethod: input.paymentMethod,
        amountTendered: input.asHold ? 0 : roundCurrency(input.amountTendered),
        changeDue,
        pointsEarned: earned,
        pointsRedeemed: input.asHold ? 0 : input.pointsRedeemed,
        appliedPromoIds: input.appliedPromoIds,
        status: input.asHold ? 'held' : 'completed',
        holdNote: input.holdNote,
        simulatedPaymentNote: input.asHold
          ? 'Held cart — not posted yet'
          : `Simulated ${input.paymentMethod.replace(/_/g, ' ')} entry — no external payment processed`,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      commit((s) => {
        let nextSales = input.resumedSaleId
          ? s.sales.filter((x) => x.id !== input.resumedSaleId)
          : s.sales;
        nextSales = [sale, ...nextSales];

        let nextBatches = s.stockBatches;
        let nextMovements = s.stockMovements;
        let movSeq = s.sequences.movement;
        let nextMembers = s.loyaltyMembers;
        let nextLoyaltyTx = s.loyaltyTransactions;
        let nextPromos = s.promotions;
        let nextShifts = s.registerShifts;

        if (!input.asHold) {
          // Deduct FEFO batches atomically
          nextBatches = s.stockBatches.map((b) => {
            const ded = batchDeductions.filter((d) => d.batchId === b.id).reduce((acc, d) => acc + d.qty, 0);
            if (ded <= 0) return b;
            const avail = roundCurrency(Math.max(0, b.available - ded));
            return {
              ...b,
              available: avail,
              status: computeBatchStatus({ available: avail, expiryDate: b.expiryDate, countedQty: b.countedQty }, s.settings.nearExpiryAlertDays),
              updatedAt: nowIso(),
            };
          });

          const newMovs: StockMovement[] = batchDeductions.map((d) => {
            const ref = generateRef('MOV', movSeq++);
            return {
              id: generateId('MOV'),
              refNo: ref,
              productId: d.productId,
              batchId: d.batchId,
              type: 'sale',
              qtyDelta: -d.qty,
              fromLocation: d.location,
              reason: 'POS checkout sale',
              performedBy: ROLES[state.activeRole].staffName,
              linkedDocRef: receiptNo,
              createdAt: nowIso(),
            };
          });
          nextMovements = [...newMovs, ...s.stockMovements];

          // Update loyalty
          if (member) {
            nextMembers = s.loyaltyMembers.map((m) =>
              m.id === member.id
                ? {
                    ...m,
                    pointsBalance: Math.max(0, m.pointsBalance + earned - input.pointsRedeemed),
                    totalSpent: roundCurrency(m.totalSpent + sale.grandTotal),
                  }
                : m
            );
            if (earned > 0) {
              nextLoyaltyTx = [
                {
                  id: generateId('LTX'),
                  memberId: member.id,
                  receiptNo,
                  type: 'earn',
                  pointsDelta: earned,
                  note: `Earned on receipt ${receiptNo}`,
                  createdAt: nowIso(),
                },
                ...nextLoyaltyTx,
              ];
            }
            if (input.pointsRedeemed > 0) {
              nextLoyaltyTx = [
                {
                  id: generateId('LTX'),
                  memberId: member.id,
                  receiptNo,
                  type: 'redeem',
                  pointsDelta: -input.pointsRedeemed,
                  note: `Redeemed at Counter #${input.counterNo} (${receiptNo})`,
                  createdAt: nowIso(),
                },
                ...nextLoyaltyTx,
              ];
            }
          }

          // Update promo redemptions
          if (input.appliedPromoIds.length > 0) {
            const shareDiscount = input.appliedPromoIds.length > 0 ? roundCurrency(input.discountTotal / input.appliedPromoIds.length) : 0;
            nextPromos = s.promotions.map((p) =>
              input.appliedPromoIds.includes(p.id)
                ? {
                    ...p,
                    redemptionCount: p.redemptionCount + 1,
                    totalDiscountGiven: roundCurrency(p.totalDiscountGiven + shareDiscount),
                  }
                : p
            );
          }

          // Update open shift totals
          if (openShift) {
            nextShifts = s.registerShifts.map((sh) => {
              if (sh.id !== openShift.id) return sh;
              const isCash = input.paymentMethod === 'cash';
              const nextCashSales = roundCurrency(sh.cashSalesTotal + (isCash ? sale.grandTotal : 0));
              const nextDigital = roundCurrency(sh.digitalSalesDemoTotal + (!isCash ? sale.grandTotal : 0));
              return {
                ...sh,
                cashSalesTotal: nextCashSales,
                digitalSalesDemoTotal: nextDigital,
                expectedCash: roundCurrency(sh.openingCash + nextCashSales - sh.refundsTotal),
                receiptsCount: sh.receiptsCount + 1,
              };
            });
          }
        }

        return {
          sales: nextSales,
          stockBatches: nextBatches,
          stockMovements: nextMovements,
          loyaltyMembers: nextMembers,
          loyaltyTransactions: nextLoyaltyTx,
          promotions: nextPromos,
          registerShifts: nextShifts,
          sequences: { ...s.sequences, receipt: rcpSeq + 1, movement: movSeq },
          activityLogs: [
            makeLog(
              state.activeRole,
              'pos',
              input.asHold ? 'CART_HELD' : 'SALE_COMPLETED',
              `${input.asHold ? 'Held cart' : 'Completed sale'} ${receiptNo} at Counter #${input.counterNo} — ₹${sale.grandTotal.toFixed(2)}`,
              receiptNo,
              sale.id
            ),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });

      return { ok: true, data: sale };
    },

    voidSale: (saleId, reason) => {
      const state = get();
      const sale = state.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status === 'voided') return { ok: false, error: 'Sale is already voided.' };

      commit((s) => {
        let nextBatches = s.stockBatches;
        let nextMovs = s.stockMovements;
        let movSeq = s.sequences.movement;

        if (sale.status !== 'held') {
          for (const line of sale.lines) {
            if (line.batchId) {
              const netQty = roundCurrency(line.qty - line.returnedQty);
              if (netQty > 0) {
                nextBatches = nextBatches.map((b) =>
                  b.id === line.batchId
                    ? { ...b, available: roundCurrency(b.available + netQty), updatedAt: nowIso() }
                    : b
                );
                nextMovs = [
                  {
                    id: generateId('MOV'),
                    refNo: generateRef('MOV', movSeq++),
                    productId: line.productId,
                    batchId: line.batchId,
                    type: 'reversal',
                    qtyDelta: netQty,
                    reason: `Sale voided: ${reason}`,
                    performedBy: ROLES[state.activeRole].staffName,
                    linkedDocRef: sale.receiptNo,
                    createdAt: nowIso(),
                  },
                  ...nextMovs,
                ];
              }
            }
          }
        }

        return {
          sales: s.sales.map((x) =>
            x.id === saleId ? { ...x, status: 'voided', voidReason: reason, updatedAt: nowIso() } : x
          ),
          stockBatches: nextBatches,
          stockMovements: nextMovs,
          sequences: { ...s.sequences, movement: movSeq },
          activityLogs: [
            makeLog(state.activeRole, 'pos', 'SALE_VOIDED', `Voided ${sale.receiptNo}: ${reason}`, sale.receiptNo, saleId),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });
      return { ok: true };
    },

    deleteHeldCart: (saleId) => {
      const state = get();
      const target = state.sales.find((s) => s.id === saleId && s.status === 'held');
      if (!target) return { ok: false, error: 'Only held carts can be discarded.' };
      commit((s) => ({
        sales: s.sales.filter((x) => x.id !== saleId),
      }));
      return { ok: true };
    },

    // --- PROMOTIONS & LOYALTY ---
    savePromotion: (input, existingId) => {
      const state = get();
      if (!input.code.trim() || !input.name.trim()) return { ok: false, error: 'Code and campaign name are required.' };
      if (input.endDate < input.startDate) return { ok: false, error: 'End date cannot precede start date.' };
      if (input.discountValue < 0) return { ok: false, error: 'Discount value cannot be negative.' };
      if (input.type === 'percentage' && input.discountValue > 90) {
        return { ok: false, error: 'Percentage discount cannot exceed 90%.' };
      }
      const dup = state.promotions.find((p) => p.code.toLowerCase() === input.code.trim().toLowerCase() && p.id !== existingId);
      if (dup) return { ok: false, error: `Promo code "${input.code}" already exists.` };

      if (existingId) {
        let updated: Promotion | undefined;
        commit((s) => ({
          promotions: s.promotions.map((p) => {
            if (p.id !== existingId) return p;
            updated = { ...p, ...input, code: input.code.trim().toUpperCase(), updatedAt: nowIso() };
            return updated;
          }),
          activityLogs: [
            makeLog(state.activeRole, 'promotions', 'PROMO_UPDATED', `Updated promotion ${input.code.toUpperCase()}`, input.code.toUpperCase(), existingId),
            ...s.activityLogs,
          ].slice(0, 120),
        }));
        return { ok: true, data: updated };
      }

      const promo: Promotion = {
        ...input,
        id: generateId('PRM'),
        code: input.code.trim().toUpperCase(),
        redemptionCount: 0,
        totalDiscountGiven: 0,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      commit((s) => ({
        promotions: [promo, ...s.promotions],
        activityLogs: [
          makeLog(state.activeRole, 'promotions', 'PROMO_CREATED', `Created promotion ${promo.code} (${promo.name})`, promo.code, promo.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: promo };
    },

    togglePromotionStatus: (id, status) => {
      const state = get();
      const target = state.promotions.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Promotion not found.' };
      commit((s) => ({
        promotions: s.promotions.map((p) => (p.id === id ? { ...p, status, updatedAt: nowIso() } : p)),
        activityLogs: [
          makeLog(state.activeRole, 'promotions', 'PROMO_STATUS', `Set promotion ${target.code} to ${status}`, target.code, id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    addLoyaltyMember: (input) => {
      if (!input.name.trim() || !input.phone.trim()) {
        return { ok: false, error: 'Member name and phone are required.' };
      }
      const member: LoyaltyMember = {
        id: generateId('MEM'),
        memberCode: `LM-${Math.floor(1100 + Math.random() * 8899)}`,
        name: input.name.trim(),
        phone: input.phone.trim(),
        tier: input.tier,
        pointsBalance: 0,
        totalSpent: 0,
        createdAt: nowIso(),
      };
      commit((s) => ({
        loyaltyMembers: [member, ...s.loyaltyMembers],
        activityLogs: [
          makeLog(get().activeRole, 'promotions', 'MEMBER_ADDED', `Enrolled loyalty member ${member.name} (${member.memberCode})`, member.memberCode, member.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: member };
    },

    // --- PURCHASES & SUPPLIERS ---
    saveSupplier: (input, existingId) => {
      if (!input.name.trim() || !input.code.trim()) return { ok: false, error: 'Supplier code and name are required.' };
      if (existingId) {
        let updated: Supplier | undefined;
        commit((s) => ({
          suppliers: s.suppliers.map((sup) => {
            if (sup.id !== existingId) return sup;
            updated = { ...sup, ...input, code: input.code.trim().toUpperCase() };
            return updated;
          }),
        }));
        return { ok: true, data: updated };
      }
      const sup: Supplier = {
        ...input,
        id: generateId('SUP'),
        code: input.code.trim().toUpperCase(),
        balancePayable: 0,
        createdAt: nowIso(),
      };
      commit((s) => ({
        suppliers: [sup, ...s.suppliers],
        activityLogs: [
          makeLog(get().activeRole, 'purchases', 'SUPPLIER_ADDED', `Added supplier ${sup.name}`, sup.code, sup.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: sup };
    },

    savePurchaseOrder: (input, existingId) => {
      const state = get();
      if (!input.supplierId || input.lines.length === 0) {
        return { ok: false, error: 'Supplier and at least one SKU line are required.' };
      }
      if (input.dueDate < input.orderDate) {
        return { ok: false, error: 'Due date cannot precede order date.' };
      }

      const lines = input.lines.map((l, idx) => {
        const sub = roundCurrency(l.orderedQty * l.unitCostSnapshot);
        const tax = roundCurrency(sub * (l.taxRate / 100));
        return {
          id: `PL-${Date.now().toString(36)}-${idx}`,
          productId: l.productId,
          orderedQty: l.orderedQty,
          receivedQty: 0,
          unitCostSnapshot: roundCurrency(l.unitCostSnapshot),
          taxRate: l.taxRate,
          lineTotal: roundCurrency(sub + tax),
        };
      });
      const subtotal = roundCurrency(input.lines.reduce((s, l) => s + l.orderedQty * l.unitCostSnapshot, 0));
      const taxTotal = roundCurrency(input.lines.reduce((s, l) => s + l.orderedQty * l.unitCostSnapshot * (l.taxRate / 100), 0));
      const grandTotal = roundCurrency(subtotal + taxTotal);

      if (existingId) {
        let updated: PurchaseOrder | undefined;
        commit((s) => ({
          purchaseOrders: s.purchaseOrders.map((po) => {
            if (po.id !== existingId) return po;
            updated = { ...po, ...input, lines, subtotal, taxTotal, grandTotal, updatedAt: nowIso() };
            return updated;
          }),
        }));
        return { ok: true, data: updated };
      }

      const poSeq = state.sequences.po;
      const poNo = generateRef(state.settings.poPrefix, poSeq);
      const po: PurchaseOrder = {
        id: generateId('PO'),
        poNo,
        supplierId: input.supplierId,
        status: input.status ?? 'pending_approval',
        orderDate: input.orderDate,
        dueDate: input.dueDate,
        invoiceNo: input.invoiceNo,
        lines,
        subtotal,
        taxTotal,
        grandTotal,
        amountPaid: 0,
        notes: input.notes,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      commit((s) => ({
        purchaseOrders: [po, ...s.purchaseOrders],
        sequences: { ...s.sequences, po: poSeq + 1 },
        activityLogs: [
          makeLog(state.activeRole, 'purchases', 'PO_CREATED', `Created ${poNo} (₹${grandTotal.toFixed(2)})`, poNo, po.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: po };
    },

    updatePurchaseOrderStatus: (poId, status) => {
      const state = get();
      const po = state.purchaseOrders.find((p) => p.id === poId);
      if (!po) return { ok: false, error: 'PO not found.' };
      commit((s) => ({
        purchaseOrders: s.purchaseOrders.map((p) =>
          p.id === poId
            ? {
                ...p,
                status,
                approvedBy: status === 'approved' ? ROLES[state.activeRole].staffName : p.approvedBy,
                updatedAt: nowIso(),
              }
            : p
        ),
        activityLogs: [
          makeLog(state.activeRole, 'purchases', `PO_${status.toUpperCase()}`, `Set ${po.poNo} status to ${status}`, po.poNo, poId),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    receivePurchaseOrder: (poId, invoiceNo, batchInputs) => {
      const state = get();
      const po = state.purchaseOrders.find((p) => p.id === poId);
      if (!po) return { ok: false, error: 'PO not found.' };
      if (po.status !== 'approved' && po.status !== 'partially_received') {
        return { ok: false, error: 'Only approved or partially received POs can receive goods.' };
      }

      let batchSeq = state.sequences.batch;
      let movSeq = state.sequences.movement;
      const newBatches: StockBatch[] = [];
      const newMovs: StockMovement[] = [];
      let receivedValue = 0;

      const updatedLines = po.lines.map((line) => {
        const input = batchInputs.find((bi) => bi.lineId === line.id);
        if (!input || input.receiveQty <= 0) return line;
        const product = state.products.find((p) => p.id === line.productId);
        const batchId = generateId('STK');
        const batchRef = generateRef(state.settings.batchPrefix, batchSeq++);
        const bCode = input.batchCode.trim().toUpperCase() || `${po.poNo}-${batchSeq}`;
        newBatches.push({
          id: batchId,
          refNo: batchRef,
          productId: line.productId,
          location: 'Receiving Bay',
          locationType: 'staging',
          batchCode: bCode,
          expiryDate: input.expiryDate || undefined,
          available: roundCurrency(input.receiveQty),
          reserved: 0,
          damaged: 0,
          unitCostSnapshot: line.unitCostSnapshot,
          supplierId: po.supplierId,
          purchaseOrderId: po.id,
          status: computeBatchStatus({ available: input.receiveQty, expiryDate: input.expiryDate }, state.settings.nearExpiryAlertDays),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
        newMovs.push({
          id: generateId('MOV'),
          refNo: generateRef('MOV', movSeq++),
          productId: line.productId,
          batchId,
          type: 'receive',
          qtyDelta: roundCurrency(input.receiveQty),
          toLocation: 'Receiving Bay',
          reason: `Supplier GRN receipt (${product?.sku ?? line.productId})`,
          performedBy: ROLES[state.activeRole].staffName,
          linkedDocRef: po.poNo,
          createdAt: nowIso(),
        });
        receivedValue += roundCurrency(input.receiveQty * line.unitCostSnapshot * (1 + line.taxRate / 100));
        return {
          ...line,
          receivedQty: roundCurrency(line.receivedQty + input.receiveQty),
          batchCode: bCode,
          expiryDate: input.expiryDate || line.expiryDate,
        };
      });

      if (newBatches.length === 0) {
        return { ok: false, error: 'Enter a positive received quantity for at least one line.' };
      }

      const allReceived = updatedLines.every((l) => l.receivedQty >= l.orderedQty);

      commit((s) => ({
        purchaseOrders: s.purchaseOrders.map((p) =>
          p.id === poId
            ? {
                ...p,
                lines: updatedLines,
                invoiceNo: invoiceNo || p.invoiceNo,
                status: allReceived ? 'received' : 'partially_received',
                receivedAt: nowIso(),
                updatedAt: nowIso(),
              }
            : p
        ),
        stockBatches: [...newBatches, ...s.stockBatches],
        stockMovements: [...newMovs, ...s.stockMovements],
        suppliers: s.suppliers.map((sup) =>
          sup.id === po.supplierId
            ? { ...sup, balancePayable: roundCurrency(sup.balancePayable + receivedValue) }
            : sup
        ),
        sequences: { ...s.sequences, batch: batchSeq, movement: movSeq },
        activityLogs: [
          makeLog(state.activeRole, 'purchases', 'GRN_RECEIVED', `Received ${newBatches.length} batch(es) under ${po.poNo} (Invoice ${invoiceNo || 'pending'})`, po.poNo, poId),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    recordSupplierPayment: (input) => {
      const state = get();
      if (input.amount <= 0) return { ok: false, error: 'Payment amount must be positive.' };
      const supplier = state.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) return { ok: false, error: 'Supplier not found.' };

      const paySeq = state.sequences.payment;
      const refNo = generateRef('PAY', paySeq);
      commit((s) => ({
        supplierPayments: [
          {
            id: generateId('SPY'),
            refNo,
            supplierId: input.supplierId,
            purchaseOrderId: input.purchaseOrderId,
            amount: roundCurrency(input.amount),
            method: input.method,
            referenceNote: `${input.referenceNote || 'Simulated payment'} (Demo)`,
            date: todayIsoDate(),
            createdAt: nowIso(),
          },
          ...s.supplierPayments,
        ],
        suppliers: s.suppliers.map((sup) =>
          sup.id === input.supplierId
            ? { ...sup, balancePayable: roundCurrency(Math.max(0, sup.balancePayable - input.amount)) }
            : sup
        ),
        purchaseOrders: input.purchaseOrderId
          ? s.purchaseOrders.map((po) =>
              po.id === input.purchaseOrderId
                ? { ...po, amountPaid: roundCurrency(po.amountPaid + input.amount), updatedAt: nowIso() }
                : po
            )
          : s.purchaseOrders,
        sequences: { ...s.sequences, payment: paySeq + 1 },
        activityLogs: [
          makeLog(state.activeRole, 'purchases', 'SUPPLIER_PAYMENT_DEMO', `Recorded demo payable entry of ₹${input.amount.toFixed(2)} to ${supplier.name}`, refNo),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    // --- RETURNS & REGISTER CLOSE ---
    createReturn: (input) => {
      const state = get();
      const sale = state.sales.find((s) => s.id === input.saleId);
      if (!sale || sale.status === 'held' || sale.status === 'voided') {
        return { ok: false, error: 'Only completed receipts are eligible for returns.' };
      }
      const line = sale.lines.find((l) => l.productId === input.productId);
      if (!line) return { ok: false, error: 'Item not found on the selected receipt.' };
      const maxReturnable = roundCurrency(line.qty - line.returnedQty);
      if (input.qty <= 0 || input.qty > maxReturnable) {
        return { ok: false, error: `Return qty must be between 0.01 and ${maxReturnable} (original line constraint).` };
      }

      const rtnSeq = state.sequences.returnNo;
      const returnNo = generateRef(state.settings.returnPrefix, rtnSeq);
      const unitPaid = line.qty > 0 ? line.lineTotal / line.qty : line.unitPrice;
      const refundAmount = roundCurrency(unitPaid * input.qty);

      const ret: CustomerReturn = {
        id: generateId('RTN'),
        returnNo,
        saleId: sale.id,
        receiptNo: sale.receiptNo,
        productId: line.productId,
        batchId: line.batchId,
        sku: line.sku,
        itemName: line.name,
        qty: roundCurrency(input.qty),
        maxOriginalQty: maxReturnable,
        refundAmount,
        reason: input.reason,
        condition: input.condition,
        disposition: 'pending',
        status: 'pending_approval',
        requestedBy: ROLES[state.activeRole].staffName,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      commit((s) => ({
        returns: [ret, ...s.returns],
        sequences: { ...s.sequences, returnNo: rtnSeq + 1 },
        activityLogs: [
          makeLog(state.activeRole, 'returns', 'RETURN_CREATED', `Created return ${returnNo} for ${input.qty}× ${line.name} against ${sale.receiptNo}`, returnNo, ret.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: ret };
    },

    processReturn: (returnId, approve, disposition = 'restock_shelf', rejectionReason) => {
      const state = get();
      const ret = state.returns.find((r) => r.id === returnId);
      if (!ret || ret.status !== 'pending_approval') {
        return { ok: false, error: 'Return is not pending approval.' };
      }

      commit((s) => {
        let nextSales = s.sales;
        let nextBatches = s.stockBatches;
        let nextMovs = s.stockMovements;
        let nextShifts = s.registerShifts;
        let movSeq = s.sequences.movement;

        if (approve) {
          nextSales = s.sales.map((sale) => {
            if (sale.id !== ret.saleId) return sale;
            const lines = sale.lines.map((l) =>
              l.productId === ret.productId
                ? { ...l, returnedQty: roundCurrency(l.returnedQty + ret.qty) }
                : l
            );
            const allReturned = lines.every((l) => l.returnedQty >= l.qty);
            return {
              ...sale,
              lines,
              status: allReturned ? 'returned' : 'partially_returned',
              updatedAt: nowIso(),
            };
          });

          if (ret.batchId) {
            nextBatches = s.stockBatches.map((b) => {
              if (b.id !== ret.batchId) return b;
              if (disposition === 'restock_shelf') {
                const avail = roundCurrency(b.available + ret.qty);
                return {
                  ...b,
                  available: avail,
                  status: computeBatchStatus({ available: avail, expiryDate: b.expiryDate }, s.settings.nearExpiryAlertDays),
                  updatedAt: nowIso(),
                };
              }
              return { ...b, damaged: roundCurrency(b.damaged + ret.qty), updatedAt: nowIso() };
            });

            nextMovs = [
              {
                id: generateId('MOV'),
                refNo: generateRef('MOV', movSeq++),
                productId: ret.productId,
                batchId: ret.batchId,
                type: disposition === 'restock_shelf' ? 'return_restock' : 'return_damage',
                qtyDelta: disposition === 'restock_shelf' ? ret.qty : 0,
                reason: `Authorised return ${ret.returnNo} (${disposition.replace(/_/g, ' ')})`,
                performedBy: ROLES[state.activeRole].staffName,
                linkedDocRef: ret.returnNo,
                createdAt: nowIso(),
              },
              ...nextMovs,
            ];
          }

          // Update open shift refunds for the active counter
          const openShift = s.registerShifts.find((sh) => sh.status === 'open');
          if (openShift) {
            nextShifts = s.registerShifts.map((sh) =>
              sh.id === openShift.id
                ? {
                    ...sh,
                    refundsTotal: roundCurrency(sh.refundsTotal + ret.refundAmount),
                    expectedCash: roundCurrency(sh.openingCash + sh.cashSalesTotal - (sh.refundsTotal + ret.refundAmount)),
                  }
                : sh
            );
          }
        }

        return {
          returns: s.returns.map((r) =>
            r.id === returnId
              ? {
                  ...r,
                  status: approve ? 'completed' : 'rejected',
                  disposition: approve ? disposition : 'pending',
                  approvedBy: ROLES[state.activeRole].staffName,
                  rejectionReason: !approve ? rejectionReason : undefined,
                  updatedAt: nowIso(),
                }
              : r
          ),
          sales: nextSales,
          stockBatches: nextBatches,
          stockMovements: nextMovs,
          registerShifts: nextShifts,
          sequences: { ...s.sequences, movement: movSeq },
          activityLogs: [
            makeLog(
              state.activeRole,
              'returns',
              approve ? 'RETURN_APPROVED' : 'RETURN_REJECTED',
              `${approve ? 'Approved' : 'Rejected'} return ${ret.returnNo} (₹${ret.refundAmount.toFixed(2)})`,
              ret.returnNo,
              returnId
            ),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });
      return { ok: true };
    },

    openRegisterShift: (counterNo, openingCash) => {
      const state = get();
      if (openingCash < 0) return { ok: false, error: 'Opening cash cannot be negative.' };
      const alreadyOpen = state.registerShifts.find((s) => s.counterNo === counterNo && s.status === 'open');
      if (alreadyOpen) return { ok: false, error: `Counter #${counterNo} already has an open shift (${alreadyOpen.shiftNo}).` };

      const shSeq = state.sequences.shift;
      const shiftNo = generateRef('SHF', shSeq);
      const shift: RegisterShift = {
        id: generateId('SHF'),
        shiftNo,
        counterNo,
        cashierName: ROLES[state.activeRole].staffName,
        openedAt: nowIso(),
        openingCash: roundCurrency(openingCash),
        expectedCash: roundCurrency(openingCash),
        cashSalesTotal: 0,
        digitalSalesDemoTotal: 0,
        refundsTotal: 0,
        receiptsCount: 0,
        status: 'open',
      };
      commit((s) => ({
        registerShifts: [shift, ...s.registerShifts],
        sequences: { ...s.sequences, shift: shSeq + 1 },
        activityLogs: [
          makeLog(state.activeRole, 'returns', 'SHIFT_OPENED', `Opened Counter #${counterNo} shift ${shiftNo} with ₹${openingCash.toFixed(2)}`, shiftNo, shift.id),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true, data: shift };
    },

    closeRegisterShift: (shiftId, countedCash, varianceNote) => {
      const state = get();
      const shift = state.registerShifts.find((s) => s.id === shiftId);
      if (!shift || shift.status !== 'open') return { ok: false, error: 'Shift is not open.' };
      if (countedCash < 0) return { ok: false, error: 'Counted cash cannot be negative.' };

      const variance = roundCurrency(countedCash - shift.expectedCash);
      const needsReview = Math.abs(variance) > state.settings.maxCashVarianceThreshold;

      commit((s) => ({
        registerShifts: s.registerShifts.map((sh) =>
          sh.id === shiftId
            ? {
                ...sh,
                countedCash: roundCurrency(countedCash),
                variance,
                closedAt: nowIso(),
                status: needsReview ? 'pending_review' : 'closed',
                varianceNote,
              }
            : sh
        ),
        notifications: needsReview
          ? [
              makeNotif(
                'Cash Variance Exceeds Threshold',
                `Counter #${shift.counterNo} (${shift.shiftNo}) closed with variance ₹${variance.toFixed(2)}.`,
                'warning',
                '/returns'
              ),
              ...s.notifications,
            ]
          : s.notifications,
        activityLogs: [
          makeLog(
            state.activeRole,
            'returns',
            'SHIFT_CLOSED',
            `Closed ${shift.shiftNo} (Expected ₹${shift.expectedCash.toFixed(2)}, Counted ₹${countedCash.toFixed(2)}, Variance ₹${variance.toFixed(2)})`,
            shift.shiftNo,
            shiftId
          ),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    approveShiftReview: (shiftId, note) => {
      const state = get();
      const shift = state.registerShifts.find((s) => s.id === shiftId);
      if (!shift || shift.status !== 'pending_review') return { ok: false, error: 'Shift is not pending review.' };
      commit((s) => ({
        registerShifts: s.registerShifts.map((sh) =>
          sh.id === shiftId
            ? {
                ...sh,
                status: 'closed',
                reviewedBy: ROLES[state.activeRole].staffName,
                varianceNote: note ? `${sh.varianceNote ?? ''} | Supervisor: ${note}` : sh.varianceNote,
              }
            : sh
        ),
        activityLogs: [
          makeLog(state.activeRole, 'returns', 'SHIFT_REVIEW_APPROVED', `Supervisor signed off variance on ${shift.shiftNo}`, shift.shiftNo, shiftId),
          ...s.activityLogs,
        ].slice(0, 120),
      }));
      return { ok: true };
    },

    // --- SETTINGS & BACKUP ---
    updateSettings: (partial) => {
      commit((s) => {
        const nextSettings = { ...s.settings, ...partial };
        if (partial.theme) applyTheme(partial.theme);
        return {
          settings: nextSettings,
          activityLogs: [
            makeLog(get().activeRole, 'settings', 'SETTINGS_UPDATED', 'Updated store configuration preferences'),
            ...s.activityLogs,
          ].slice(0, 120),
        };
      });
    },

    toggleTheme: () => {
      const current = get().settings.theme;
      get().updateSettings({ theme: current === 'dark' ? 'light' : 'dark' });
    },

    importBackupJson: (jsonString) => {
      try {
        const parsed = JSON.parse(jsonString) as Partial<SuperMartData>;
        if (
          !parsed ||
          parsed.schemaVersion !== 1 ||
          !Array.isArray(parsed.products) ||
          !Array.isArray(parsed.stockBatches) ||
          !Array.isArray(parsed.sales) ||
          !parsed.settings
        ) {
          return { ok: false, error: 'Invalid backup schema. Missing required collections or schemaVersion mismatch.' };
        }
        // Check relational integrity: every stock batch references an existing product
        const productIds = new Set(parsed.products.map((p) => p.id));
        const brokenBatch = parsed.stockBatches.find((b) => !productIds.has(b.productId));
        if (brokenBatch) {
          return { ok: false, error: `Integrity check failed: Stock batch ${brokenBatch.refNo} references missing product ID ${brokenBatch.productId}.` };
        }
        commit(() => parsed as SuperMartData);
        applyTheme(parsed.settings.theme ?? 'light');
        return { ok: true };
      } catch (e) {
        return { ok: false, error: `Failed to parse JSON backup: ${e instanceof Error ? e.message : 'Unknown error'}` };
      }
    },

    resetDemoData: () => {
      const fresh = createSeedData();
      saveData(fresh);
      applyTheme(fresh.settings.theme);
      set({ ...fresh, toasts: [] });
      get().pushToast({
        title: 'Demo data reset',
        description: 'All collections have been restored to their initial seeded state.',
        variant: 'info',
      });
    },
  };
});
