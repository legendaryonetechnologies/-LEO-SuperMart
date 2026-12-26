import React, { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ScanLine,
  Trash2,
  PauseCircle,
  PlayCircle,
  Printer,
  Tag,
  UserPlus,
  Receipt,
  CheckCircle2,
  XCircle,
  Download,
} from 'lucide-react';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { ROLES } from '@/data/roles';
import { CheckoutSale, PaymentMethod } from '@/types/domain';
import {
  calculateCartLine,
  evaluateCartPromotions,
  getProductStockSummary,
} from '@/lib/businessRules';
import { exportReceiptPdf } from '@/lib/exports';
import { formatCurrency, formatDateTime, roundCurrency } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
} from '@/components/ui/Primitives';

interface DraftCartItem {
  productId: string;
  qty: number;
}

export function PosCheckoutPage() {
  const [searchParams] = useSearchParams();
  const receiptParam = searchParams.get('receipt');

  const {
    products,
    stockBatches,
    sales,
    promotions,
    loyaltyMembers,
    registerShifts,
    settings,
    activeRole,
    activeCounter,
    completeSale,
    voidSale,
    deleteHeldCart,
    pushToast,
  } = useSuperMartStore();

  const canOperate = ROLES[activeRole].permissions.pos.operate;
  const canVoid = ROLES[activeRole].permissions.pos.void;

  const [tab, setTab] = useState<'register' | 'held' | 'receipts'>(receiptParam ? 'receipts' : 'register');
  const [scanInput, setScanInput] = useState('');
  const [cart, setCart] = useState<DraftCartItem[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountTendered, setAmountTendered] = useState<string>('');
  const [holdNote, setHoldNote] = useState('');
  const [resumedSaleId, setResumedSaleId] = useState<string | undefined>();
  const [receiptPreview, setReceiptPreview] = useState<CheckoutSale | null>(
    receiptParam ? sales.find((s) => s.id === receiptParam) ?? null : null
  );

  const scanRef = useRef<HTMLInputElement>(null);

  const openShift = registerShifts.find((sh) => sh.counterNo === activeCounter && sh.status === 'open');
  const heldCarts = sales.filter((s) => s.status === 'held');
  const postedReceipts = sales.filter((s) => s.status !== 'held');

  const selectedMember = loyaltyMembers.find((m) => m.id === selectedMemberId);

  const addProductToCart = (productId: string, qtyDelta = 1) => {
    const product = products.find((p) => p.id === productId);
    if (!product || product.isArchived) return;
    const stock = getProductStockSummary(product.id, stockBatches, settings.nearExpiryAlertDays);
    if (stock.sellableAvailable <= 0) {
      pushToast({
        title: 'Out of sellable stock',
        description: stock.hasExpired
          ? `${product.name} only has expired batches (automatically blocked from sale).`
          : `${product.name} has zero available stock.`,
        variant: 'error',
      });
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      const nextQty = existing ? roundCurrency(existing.qty + qtyDelta) : qtyDelta;
      if (nextQty > stock.sellableAvailable) {
        pushToast({
          title: 'Stock limit reached',
          description: `Max non-expired qty for ${product.name}: ${stock.sellableAvailable} ${product.packUnit}`,
          variant: 'warning',
        });
        return prev;
      }
      if (existing) return prev.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i));
      return [...prev, { productId, qty: nextQty }];
    });
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = scanInput.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) =>
        !p.isArchived &&
        (p.barcode.toLowerCase() === q ||
          p.sku.toLowerCase() === q ||
          p.name.toLowerCase().includes(q))
    );
    if (!match) {
      pushToast({ title: 'Barcode / SKU not found', description: `No active product matches "${scanInput}"`, variant: 'warning' });
      return;
    }
    addProductToCart(match.id, match.isWeighted ? 1 : 1);
    setScanInput('');
    scanRef.current?.focus();
  };

  // Evaluate promotions & compute lines live
  const computed = useMemo(() => {
    const evalInput = cart
      .map((item) => {
        const p = products.find((x) => x.id === item.productId);
        if (!p) return null;
        return { productId: p.id, qty: item.qty, unitPrice: p.price, category: p.category };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const promoEval = evaluateCartPromotions(evalInput, promotions);

    const lines = cart
      .map((item) => {
        const p = products.find((x) => x.id === item.productId);
        if (!p) return null;
        const disc = promoEval.lineDiscounts[p.id];
        return calculateCartLine(
          p,
          item.qty,
          disc?.amount ?? 0,
          disc?.promoIds ?? [],
          settings.taxInclusivePricing
        );
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const subtotal = roundCurrency(lines.reduce((s, l) => s + l.lineSubtotal, 0));
    const taxTotal = roundCurrency(lines.reduce((s, l) => s + l.lineTax, 0));
    const prePointsTotal = roundCurrency(lines.reduce((s, l) => s + l.lineTotal, 0));
    const maxRedeemablePts = selectedMember ? Math.min(selectedMember.pointsBalance, Math.floor(prePointsTotal)) : 0;
    const safePoints = Math.max(0, Math.min(pointsToRedeem, maxRedeemablePts));
    const pointsValue = roundCurrency(safePoints * settings.pointValueInr);
    const discountTotal = roundCurrency(promoEval.totalDiscount + pointsValue);
    const grandTotal = roundCurrency(Math.max(0, prePointsTotal - pointsValue));

    return {
      lines,
      promoEval,
      subtotal,
      taxTotal,
      discountTotal,
      grandTotal,
      safePoints,
      maxRedeemablePts,
    };
  }, [cart, products, promotions, settings.taxInclusivePricing, settings.pointValueInr, selectedMember, pointsToRedeem]);

  const handleCheckout = (asHold = false) => {
    if (!canOperate) {
      pushToast({ title: 'Role restricted', description: 'Switch to Cashier, Floor Supervisor, or Store Owner to post sales.', variant: 'warning' });
      return;
    }
    const tenderedNum = paymentMethod === 'cash' ? Number(amountTendered || computed.grandTotal) : computed.grandTotal;
    const res = completeSale({
      counterNo: activeCounter,
      lines: computed.lines,
      subtotal: computed.subtotal,
      discountTotal: computed.discountTotal,
      taxTotal: computed.taxTotal,
      grandTotal: computed.grandTotal,
      paymentMethod,
      amountTendered: asHold ? 0 : tenderedNum,
      customerId: selectedMemberId || undefined,
      pointsRedeemed: asHold ? 0 : computed.safePoints,
      pointsMultiplier: computed.promoEval.pointsMultiplier,
      appliedPromoIds: computed.promoEval.appliedPromos.map((p) => p.id),
      holdNote: asHold ? holdNote || 'Customer stepped away' : undefined,
      asHold,
      resumedSaleId,
    });
    if (!res.ok) {
      pushToast({ title: asHold ? 'Hold failed' : 'Checkout blocked', description: res.error, variant: 'error' });
      return;
    }
    pushToast({
      title: asHold ? `Cart held as ${res.data?.receiptNo}` : `Receipt ${res.data?.receiptNo} posted`,
      description: asHold ? 'Resume anytime from Held Carts tab.' : 'FEFO non-expired stock deducted & shift updated.',
      variant: 'success',
    });
    if (!asHold && res.data) {
      setReceiptPreview(res.data);
    }
    setCart([]);
    setPointsToRedeem(0);
    setAmountTendered('');
    setHoldNote('');
    setResumedSaleId(undefined);
    scanRef.current?.focus();
  };

  const handleResume = (held: CheckoutSale) => {
    setCart(held.lines.map((l) => ({ productId: l.productId, qty: l.qty })));
    setSelectedMemberId(held.customerId ?? '');
    setResumedSaleId(held.id);
    setTab('register');
    pushToast({ title: `Resumed ${held.receiptNo}`, variant: 'info' });
  };

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);
  const quickProducts = products.filter((p) => !p.isArchived).slice(0, 12);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">POS & Checkout Counters</h1>
          <p className="text-xs text-stone-500">
            Counter #{activeCounter} • {openShift ? `Open shift ${openShift.shiftNo} (${openShift.cashierName})` : 'No active shift on this counter — open in Returns & Register Close'} • All payments are simulated local entries.
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
          <button onClick={() => setTab('register')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'register' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Active Register
          </button>
          <button onClick={() => setTab('held')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'held' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Held Carts ({heldCarts.length})
          </button>
          <button onClick={() => setTab('receipts')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${tab === 'receipts' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Receipts ({postedReceipts.length})
          </button>
        </div>
      </div>

      {tab === 'register' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Scanner + Quick Item Grid */}
          <div className="lg:col-span-7 space-y-3">
            <Card className="p-3 border-2 border-forest-800/20">
              <form onSubmit={handleScanSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <ScanLine className="w-4 h-4 text-fresh-red-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    ref={scanRef}
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Scan barcode, enter SKU or item name & press Enter..."
                    className="pl-9 font-mono text-sm py-2"
                    autoFocus
                  />
                </div>
                <Button type="submit" variant="primary" size="md">
                  Add
                </Button>
              </form>
            </Card>

            <Card className="p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
                Quick-Pick Shelf Grid (Click to scan)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {quickProducts.map((p) => {
                  const st = getProductStockSummary(p.id, stockBatches, settings.nearExpiryAlertDays);
                  const blocked = st.sellableAvailable <= 0;
                  return (
                    <button
                      key={p.id}
                      onClick={() => addProductToCart(p.id, 1)}
                      disabled={blocked}
                      className="text-left p-2.5 rounded-lg border border-border-warm dark:border-stone-700 hover:border-forest-700 hover:bg-emerald-50/40 dark:hover:bg-stone-800 transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-stone-500">
                        <span>{p.sku}</span>
                        <span className={st.sellableAvailable <= p.reorderPoint ? 'text-fresh-red-600 font-bold' : 'text-emerald-700'}>
                          {st.sellableAvailable} {p.packUnit}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-stone-900 dark:text-white mt-0.5 line-clamp-2 leading-tight">
                        {p.name}
                      </div>
                      <div className="font-mono font-bold text-sm text-forest-800 dark:text-emerald-400 mt-1 tabular-nums">
                        {cur(p.price)}<span className="text-[10px] font-normal text-stone-400">/{p.packUnit}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Right: Active Cart & Payment Panel */}
          <Card className="lg:col-span-5 overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-forest-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-300" />
                <span className="font-display font-bold text-sm">Counter #{activeCounter} Basket</span>
              </div>
              <Badge tone="green">{computed.lines.length} line(s)</Badge>
            </div>

            <div className="p-3 space-y-3">
              {/* Loyalty Member */}
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-stone-400 shrink-0" />
                <Select
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value);
                    setPointsToRedeem(0);
                  }}
                  className="text-xs"
                >
                  <option value="">Walk-in Customer (No loyalty)</option>
                  {loyaltyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.memberCode}) — {m.pointsBalance} pts
                    </option>
                  ))}
                </Select>
              </div>

              {/* Cart Lines */}
              <div className="max-h-60 overflow-y-auto divide-y divide-border-warm dark:divide-stone-800 border border-border-warm dark:border-stone-800 rounded-lg">
                {computed.lines.length === 0 ? (
                  <div className="py-10 text-center text-xs text-stone-400">
                    Scan a barcode or click any shelf item to start billing.
                  </div>
                ) : (
                  computed.lines.map((line) => (
                    <div key={line.productId} className="p-2.5 flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold truncate">{line.name}</div>
                        <div className="text-[10px] text-stone-500 font-mono">
                          {cur(line.unitPrice)} × {line.qty} {line.packUnit}
                          {line.discountAmount > 0 && (
                            <span className="text-fresh-red-600 ml-1.5 font-semibold">-{cur(line.discountAmount)}</span>
                          )}
                        </div>
                      </div>
                      <input
                        type="number"
                        step={line.isWeighted ? '0.1' : '1'}
                        min={line.isWeighted ? '0.1' : '1'}
                        value={line.qty}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (val <= 0) return;
                          setCart((prev) =>
                            prev.map((i) => (i.productId === line.productId ? { ...i, qty: val } : i))
                          );
                        }}
                        className="w-16 px-2 py-1 text-xs font-mono text-right rounded border border-border-warm-strong dark:bg-stone-900"
                      />
                      <div className="w-16 text-right font-mono text-xs font-bold tabular-nums">
                        {cur(line.lineTotal)}
                      </div>
                      <button
                        onClick={() => setCart((prev) => prev.filter((i) => i.productId !== line.productId))}
                        className="text-stone-400 hover:text-fresh-red-600 cursor-pointer"
                        aria-label="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Applied Promotions Preview */}
              {computed.promoEval.appliedPromos.length > 0 && (
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-[11px] space-y-1">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Active Promos Applied (Stacking Preview)
                  </div>
                  {computed.promoEval.appliedPromos.map((pr) => (
                    <div key={pr.id} className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>{pr.code} — {pr.name}</span>
                      <span className="uppercase text-[10px] font-mono">{pr.stackingPolicy}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Loyalty Redeem */}
              {selectedMember && computed.maxRedeemablePts > 0 && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-600">Redeem pts (max {computed.maxRedeemablePts}):</span>
                  <Input
                    type="number"
                    min={0}
                    max={computed.maxRedeemablePts}
                    value={pointsToRedeem}
                    onChange={(e) => setPointsToRedeem(Number(e.target.value))}
                    className="w-24 text-right font-mono"
                  />
                </div>
              )}

              {/* Totals */}
              <div className="space-y-1 pt-2 border-t border-border-warm dark:border-stone-800 text-xs">
                <div className="flex justify-between text-stone-600">
                  <span>Taxable Subtotal</span>
                  <span className="font-mono tabular-nums">{cur(computed.subtotal)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>GST ({settings.taxInclusivePricing ? 'Inclusive' : 'Added'})</span>
                  <span className="font-mono tabular-nums">{cur(computed.taxTotal)}</span>
                </div>
                {computed.discountTotal > 0 && (
                  <div className="flex justify-between text-fresh-red-600 font-semibold">
                    <span>Total Savings</span>
                    <span className="font-mono tabular-nums">-{cur(computed.discountTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between font-display font-extrabold text-lg pt-1.5 border-t border-border-warm dark:border-stone-800">
                  <span>Grand Total</span>
                  <span className="font-mono text-forest-800 dark:text-emerald-400 tabular-nums">{cur(computed.grandTotal)}</span>
                </div>
              </div>

              {/* Payment Tender (Simulated) */}
              <div className="grid grid-cols-2 gap-2">
                <Field label="Payment Mode (Demo)">
                  <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                    <option value="cash">Cash (Local Drawer)</option>
                    <option value="upi_demo">UPI (Simulated)</option>
                    <option value="card_demo">Card (Simulated)</option>
                  </Select>
                </Field>
                <Field label={paymentMethod === 'cash' ? 'Amount Tendered (₹)' : 'Demo Paid Amount'}>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={amountTendered}
                    placeholder={String(computed.grandTotal)}
                    onChange={(e) => setAmountTendered(e.target.value)}
                    className="font-mono"
                    disabled={paymentMethod !== 'cash'}
                  />
                </Field>
              </div>
              {paymentMethod === 'cash' && Number(amountTendered) > computed.grandTotal && (
                <div className="text-xs font-semibold text-emerald-700 text-right">
                  Change Due: {cur(Number(amountTendered) - computed.grandTotal)}
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="md"
                  className="flex-1"
                  disabled={cart.length === 0}
                  onClick={() => handleCheckout(true)}
                >
                  <PauseCircle className="w-4 h-4" /> Hold Cart
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  className="flex-[1.6]"
                  disabled={cart.length === 0 || !canOperate}
                  onClick={() => handleCheckout(false)}
                >
                  <CheckCircle2 className="w-4 h-4" /> Complete Sale
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'held' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {heldCarts.length === 0 ? (
            <Card className="col-span-full p-10 text-center text-xs text-stone-400">
              No held carts on queue.
            </Card>
          ) : (
            heldCarts.map((h) => (
              <Card key={h.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm">{h.receiptNo}</span>
                  <Badge tone="amber">Counter #{h.counterNo}</Badge>
                </div>
                <p className="text-xs text-stone-500">{h.holdNote ?? 'Held cart'}</p>
                <div className="text-xs font-mono">
                  {h.lines.length} line(s) • <strong>{cur(h.grandTotal)}</strong>
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="primary" className="flex-1" onClick={() => handleResume(h)}>
                    <PlayCircle className="w-3.5 h-3.5" /> Resume
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      deleteHeldCart(h.id);
                      pushToast({ title: 'Held cart discarded', variant: 'info' });
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'receipts' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm dark:border-stone-800 text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">Receipt</th>
                  <th className="px-3.5 py-2.5">Counter / Cashier</th>
                  <th className="px-3.5 py-2.5">Customer</th>
                  <th className="px-3.5 py-2.5">Mode</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Time</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {postedReceipts.map((s) => (
                  <tr key={s.id} className="hover:bg-cream/60 dark:hover:bg-stone-800/40">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-forest-800 dark:text-emerald-400">{s.receiptNo}</td>
                    <td className="px-3.5 py-2.5">#{s.counterNo} • {s.cashierName}</td>
                    <td className="px-3.5 py-2.5">{s.customerName ?? 'Walk-in'}</td>
                    <td className="px-3.5 py-2.5 uppercase text-[10px] font-mono">{s.paymentMethod.replace(/_/g, ' ')}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums">{cur(s.grandTotal)}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={s.status === 'completed' ? 'green' : s.status === 'voided' ? 'red' : 'amber'}>
                        {s.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-stone-500 whitespace-nowrap">{formatDateTime(s.createdAt)}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="xs" onClick={() => setReceiptPreview(s)} title="View receipt">
                          <Printer className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="xs" onClick={() => exportReceiptPdf(s, settings)} title="Download PDF receipt">
                          <Download className="w-3.5 h-3.5" />
                        </Button>
                        {canVoid && s.status !== 'voided' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              voidSale(s.id, 'Voided by supervisor at POS register');
                              pushToast({ title: `Voided ${s.receiptNo}`, description: 'Stock restored via reversal movement.', variant: 'warning' });
                            }}
                            title="Void receipt"
                          >
                            <XCircle className="w-3.5 h-3.5 text-fresh-red-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Printable Receipt Modal */}
      {receiptPreview && (
        <Modal
          open={true}
          onClose={() => setReceiptPreview(null)}
          title={`Receipt ${receiptPreview.receiptNo}`}
          subtitle="Simulated thermal receipt — Powered by Legendary One"
          size="sm"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => exportReceiptPdf(receiptPreview, settings)}>
                <Download className="w-3.5 h-3.5" /> Download PDF
              </Button>
              <Button variant="primary" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" /> Print
              </Button>
            </>
          }
        >
          <div className="print-sheet font-mono text-[11px] bg-cream/60 dark:bg-stone-900 p-4 rounded-lg border border-dashed border-stone-400 space-y-2">
            <div className="text-center border-b border-dashed border-stone-400 pb-2">
              <div className="font-bold text-sm text-forest-900 dark:text-white">{settings.businessName}</div>
              <div className="text-[10px]">{settings.branchName}</div>
              <div className="text-[10px] text-stone-500">{settings.address}, {settings.cityState}</div>
              <div className="text-[10px] text-stone-500">{settings.gstinDemo}</div>
            </div>
            <div className="flex justify-between text-[10px]">
              <span>Bill: {receiptPreview.receiptNo}</span>
              <span>Counter #{receiptPreview.counterNo}</span>
            </div>
            <div className="text-[10px] text-stone-500">{formatDateTime(receiptPreview.createdAt)} • {receiptPreview.cashierName}</div>
            <div className="border-t border-b border-dashed border-stone-400 py-2 space-y-1.5">
              {receiptPreview.lines.map((l) => (
                <div key={l.id} className="flex justify-between gap-2">
                  <div>
                    <div className="font-semibold">{l.name}</div>
                    <div className="text-[10px] text-stone-500">{l.qty} {l.packUnit} × {cur(l.unitPrice)}</div>
                  </div>
                  <div className="font-bold whitespace-nowrap">{cur(l.lineTotal)}</div>
                </div>
              ))}
            </div>
            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between"><span>Subtotal</span><span>{cur(receiptPreview.subtotal)}</span></div>
              {receiptPreview.discountTotal > 0 && (
                <div className="flex justify-between text-fresh-red-600"><span>Savings</span><span>-{cur(receiptPreview.discountTotal)}</span></div>
              )}
              <div className="flex justify-between"><span>GST (Demo)</span><span>{cur(receiptPreview.taxTotal)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-stone-400">
                <span>TOTAL</span><span>{cur(receiptPreview.grandTotal)}</span>
              </div>
              <div className="text-[10px] text-stone-500 pt-1">
                {receiptPreview.simulatedPaymentNote}
              </div>
            </div>
            <div className="text-center text-[9px] text-stone-400 pt-2 border-t border-dashed border-stone-400">
              {settings.receiptFooter}<br />Powered by Legendary One • LEO SuperMart Demo
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
