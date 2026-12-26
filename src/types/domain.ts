export type RoleId =
  | 'store_owner'
  | 'floor_supervisor'
  | 'cashier'
  | 'inventory_clerk'
  | 'purchaser';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  description: string;
  staffName: string;
  permissions: {
    products: { read: boolean; write: boolean; archive: boolean };
    stock: { read: boolean; write: boolean; approve: boolean };
    pos: { read: boolean; operate: boolean; void: boolean; discount: boolean };
    promotions: { read: boolean; write: boolean; approve: boolean };
    purchases: { read: boolean; write: boolean; approve: boolean; receive: boolean };
    returns: { read: boolean; create: boolean; approve: boolean; closeRegister: boolean };
    reports: { read: boolean; export: boolean };
    settings: { read: boolean; write: boolean; reset: boolean };
  };
}

export type TaxClass = 0 | 5 | 12 | 18 | 28;
export type ProductStatus = 'active' | 'low_stock' | 'discontinued' | 'archived';

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  packUnit: string;
  isWeighted: boolean;
  packConversion: number; // units per master case/pack
  masterUnit: string;
  price: number; // selling price per packUnit (INR)
  costPrice: number; // reference unit cost
  taxClass: TaxClass;
  rackShelf: string;
  reorderPoint: number;
  imageRef?: string;
  status: ProductStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  isArchived: boolean;
}

export type StockLocationType = 'backroom' | 'shelf' | 'cold_room' | 'staging' | 'damaged_bin';
export interface StockBatch {
  id: string;
  refNo: string;
  productId: string;
  location: string;
  locationType: StockLocationType;
  batchCode: string;
  expiryDate?: string;
  available: number;
  reserved: number;
  damaged: number;
  countedQty?: number;
  variance?: number;
  unitCostSnapshot: number;
  supplierId?: string;
  purchaseOrderId?: string;
  status: 'healthy' | 'near_expiry' | 'expired' | 'variance_review' | 'depleted' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'receive'
  | 'transfer'
  | 'replenish'
  | 'sale'
  | 'return_restock'
  | 'return_damage'
  | 'spoilage'
  | 'count_adjustment'
  | 'reversal';

export interface StockMovement {
  id: string;
  refNo: string;
  productId: string;
  batchId: string;
  type: StockMovementType;
  qtyDelta: number; // positive adds, negative deducts
  fromLocation?: string;
  toLocation?: string;
  reason: string;
  performedBy: string;
  linkedDocRef?: string;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'upi_demo' | 'card_demo' | 'loyalty_points' | 'mixed';
export type SaleStatus = 'held' | 'completed' | 'partially_returned' | 'returned' | 'voided';

export interface CartLine {
  id: string;
  productId: string;
  batchId?: string;
  sku: string;
  barcode: string;
  name: string;
  packUnit: string;
  isWeighted: boolean;
  qty: number; // qty or weight
  unitPrice: number; // price snapshot
  taxRate: TaxClass;
  discountAmount: number;
  appliedPromoIds: string[];
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
  returnedQty: number;
}

export interface LoyaltyMember {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  tier: 'Silver' | 'Gold' | 'Platinum';
  pointsBalance: number;
  totalSpent: number;
  createdAt: string;
}

export interface CheckoutSale {
  id: string;
  receiptNo: string;
  counterNo: number;
  cashierName: string;
  cashierRole: RoleId;
  shiftId?: string;
  customerId?: string;
  customerName?: string;
  lines: CartLine[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  roundingAdjustment: number;
  paymentMethod: PaymentMethod;
  amountTendered: number;
  changeDue: number;
  pointsEarned: number;
  pointsRedeemed: number;
  appliedPromoIds: string[];
  status: SaleStatus;
  holdNote?: string;
  voidReason?: string;
  simulatedPaymentNote: string;
  createdAt: string;
  updatedAt: string;
}

export type PromotionType = 'percentage' | 'flat_off' | 'bogo' | 'bundle_price';
export type PromotionStatus = 'draft' | 'active' | 'scheduled' | 'expired' | 'paused' | 'archived';

export interface Promotion {
  id: string;
  code: string;
  name: string;
  type: PromotionType;
  eligibleScope: 'all' | 'category' | 'sku';
  eligibleCategories: string[];
  eligibleProductIds: string[];
  minQty: number;
  minSpend: number;
  discountValue: number; // percent or INR amount
  startDate: string;
  endDate: string;
  pointsMultiplier: number;
  stackingPolicy: 'stackable' | 'exclusive' | 'best_value_only';
  priority: number;
  status: PromotionStatus;
  redemptionCount: number;
  totalDiscountGiven: number;
  createdAt: string;
  updatedAt: string;
}

export interface LoyaltyTransaction {
  id: string;
  memberId: string;
  receiptNo?: string;
  type: 'earn' | 'redeem' | 'return_reversal' | 'manual_adjustment';
  pointsDelta: number;
  note: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  gstinDemo: string;
  paymentTermsDays: number;
  categoryFocus: string;
  balancePayable: number;
  status: 'active' | 'on_hold' | 'archived';
  createdAt: string;
}

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export interface PurchaseLine {
  id: string;
  productId: string;
  orderedQty: number;
  receivedQty: number;
  unitCostSnapshot: number;
  taxRate: TaxClass;
  batchCode?: string;
  expiryDate?: string;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  poNo: string;
  supplierId: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  dueDate: string;
  invoiceNo?: string;
  lines: PurchaseLine[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  notes?: string;
  approvedBy?: string;
  receivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierPayment {
  id: string;
  refNo: string;
  supplierId: string;
  purchaseOrderId?: string;
  amount: number;
  method: 'bank_transfer_demo' | 'cheque_demo' | 'cash_demo';
  referenceNote: string;
  date: string;
  createdAt: string;
}

export type ReturnCondition = 'resellable' | 'damaged' | 'expired' | 'opened_pack';
export type ReturnStatus = 'pending_approval' | 'approved' | 'rejected' | 'completed';

export interface CustomerReturn {
  id: string;
  returnNo: string;
  saleId: string;
  receiptNo: string;
  productId: string;
  batchId?: string;
  sku: string;
  itemName: string;
  qty: number;
  maxOriginalQty: number;
  refundAmount: number;
  reason: string;
  condition: ReturnCondition;
  disposition: 'restock_shelf' | 'move_damaged' | 'discard_spoilage' | 'pending';
  status: ReturnStatus;
  requestedBy: string;
  approvedBy?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterShift {
  id: string;
  shiftNo: string;
  counterNo: number;
  cashierName: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  expectedCash: number;
  countedCash?: number;
  variance?: number;
  cashSalesTotal: number;
  digitalSalesDemoTotal: number;
  refundsTotal: number;
  receiptsCount: number;
  status: 'open' | 'pending_review' | 'closed';
  varianceNote?: string;
  reviewedBy?: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  role: RoleId;
  module: 'products' | 'stock' | 'pos' | 'promotions' | 'purchases' | 'returns' | 'settings' | 'system';
  action: string;
  entityRef?: string;
  entityId?: string;
  summary: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface StoreSettings {
  businessName: string;
  branchName: string;
  address: string;
  cityState: string;
  phone: string;
  email: string;
  gstinDemo: string;
  currency: string;
  currencySymbol: string;
  receiptFooter: string;
  receiptPrefix: string;
  poPrefix: string;
  returnPrefix: string;
  batchPrefix: string;
  countersCount: number;
  pointsPerHundredInr: number;
  pointValueInr: number;
  nearExpiryAlertDays: number;
  maxCashVarianceThreshold: number;
  categories: string[];
  packUnits: string[];
  shelfLocations: string[];
  movementReasons: string[];
  returnReasons: string[];
  theme: 'light' | 'dark';
  workingHours: string;
  taxInclusivePricing: boolean;
}

export interface SuperMartData {
  schemaVersion: number;
  products: Product[];
  stockBatches: StockBatch[];
  stockMovements: StockMovement[];
  sales: CheckoutSale[];
  loyaltyMembers: LoyaltyMember[];
  loyaltyTransactions: LoyaltyTransaction[];
  promotions: Promotion[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  supplierPayments: SupplierPayment[];
  returns: CustomerReturn[];
  registerShifts: RegisterShift[];
  activityLogs: ActivityLog[];
  notifications: AppNotification[];
  settings: StoreSettings;
  sequences: {
    receipt: number;
    po: number;
    returnNo: number;
    batch: number;
    movement: number;
    shift: number;
    payment: number;
  };
}
