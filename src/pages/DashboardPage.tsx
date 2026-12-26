import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ScanLine,
  ShoppingBasket,
  AlertTriangle,
  Tag,
  Banknote,
  Boxes,
  ArrowUpRight,
  Clock,
  Truck,
  RotateCcw,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { Card, Badge, Button } from '@/components/ui/Primitives';
import { getProductStockSummary, isPromotionCurrentlyValid } from '@/lib/businessRules';
import { formatCurrency, formatDate, formatDateTime, roundCurrency } from '@/lib/utils';

const PIE_COLORS = ['#165330', '#c82333', '#d97706', '#2563eb'];

export function DashboardPage() {
  const navigate = useNavigate();
  const [counterFilter, setCounterFilter] = useState<'all' | number>('all');

  const {
    products,
    stockBatches,
    sales,
    promotions,
    purchaseOrders,
    returns,
    registerShifts,
    activityLogs,
    settings,
  } = useSuperMartStore();

  const metrics = useMemo(() => {
    const completedSales = sales.filter(
      (s) =>
        (s.status === 'completed' || s.status === 'partially_returned' || s.status === 'returned') &&
        (counterFilter === 'all' || s.counterNo === counterFilter)
    );
    const totalSales = roundCurrency(completedSales.reduce((acc, s) => acc + s.grandTotal, 0));
    const avgBasket = completedSales.length > 0 ? roundCurrency(totalSales / completedSales.length) : 0;
    const totalItemsSold = completedSales.reduce(
      (acc, s) => acc + s.lines.reduce((ls, l) => ls + l.qty, 0),
      0
    );
    const avgItemsPerBasket =
      completedSales.length > 0 ? roundCurrency(totalItemsSold / completedSales.length) : 0;
    const totalDiscounts = roundCurrency(completedSales.reduce((acc, s) => acc + s.discountTotal, 0));
    const heldCarts = sales.filter((s) => s.status === 'held').length;

    const activePromos = promotions.filter((p) => isPromotionCurrentlyValid(p)).length;
    const cashVarianceTotal = roundCurrency(
      registerShifts
        .filter((sh) => sh.variance !== undefined && (counterFilter === 'all' || sh.counterNo === counterFilter))
        .reduce((acc, sh) => acc + (sh.variance ?? 0), 0)
    );
    const varianceReviewCount = registerShifts.filter((sh) => sh.status === 'pending_review').length;

    const expiredBatches = stockBatches.filter((b) => b.status === 'expired' && b.available > 0);
    const nearExpiryBatches = stockBatches.filter((b) => b.status === 'near_expiry' && b.available > 0);
    const discrepancyBatches = stockBatches.filter((b) => b.status === 'variance_review');

    const lowStockProducts = products.filter((p) => {
      if (p.isArchived) return false;
      const summary = getProductStockSummary(p.id, stockBatches, settings.nearExpiryAlertDays);
      return summary.sellableAvailable <= p.reorderPoint;
    });

    const pendingPos = purchaseOrders.filter((p) => p.status === 'pending_approval');
    const pendingReturns = returns.filter((r) => r.status === 'pending_approval');

    return {
      totalSales,
      completedCount: completedSales.length,
      avgBasket,
      avgItemsPerBasket,
      totalDiscounts,
      heldCarts,
      activePromos,
      cashVarianceTotal,
      varianceReviewCount,
      expiredBatches,
      nearExpiryBatches,
      discrepancyBatches,
      lowStockProducts,
      pendingPos,
      pendingReturns,
    };
  }, [products, stockBatches, sales, promotions, purchaseOrders, returns, registerShifts, settings.nearExpiryAlertDays, counterFilter]);

  // Daily sales chart data (last 7 dates present)
  const salesChartData = useMemo(() => {
    const map = new Map<string, { date: string; sales: number; discounts: number }>();
    const filtered = sales.filter(
      (s) =>
        s.status !== 'held' &&
        s.status !== 'voided' &&
        (counterFilter === 'all' || s.counterNo === counterFilter)
    );
    for (const s of filtered) {
      const key = s.createdAt.slice(0, 10);
      const curr = map.get(key) ?? { date: formatDate(key, 'dd MMM'), sales: 0, discounts: 0 };
      curr.sales = roundCurrency(curr.sales + s.grandTotal);
      curr.discounts = roundCurrency(curr.discounts + s.discountTotal);
      map.set(key, curr);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, v]) => v);
  }, [sales, counterFilter]);

  const paymentMixData = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of sales) {
      if (s.status === 'held' || s.status === 'voided') continue;
      if (counterFilter !== 'all' && s.counterNo !== counterFilter) continue;
      const label =
        s.paymentMethod === 'cash'
          ? 'Cash'
          : s.paymentMethod === 'upi_demo'
          ? 'UPI (Demo)'
          : s.paymentMethod === 'card_demo'
          ? 'Card (Demo)'
          : 'Loyalty/Mixed';
      totals[label] = roundCurrency((totals[label] ?? 0) + s.grandTotal);
    }
    return Object.entries(totals).map(([name, value]) => ({ name, value }));
  }, [sales, counterFilter]);

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  return (
    <div className="space-y-4">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl text-stone-900 dark:text-white tracking-tight">
            Store Operations Dashboard
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Live checkout, counter cash, shelf stock & promotion snapshot — {settings.branchName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={counterFilter}
            onChange={(e) => setCounterFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border-warm-strong bg-white dark:bg-[#19211d] dark:border-stone-700"
          >
            <option value="all">All Counters</option>
            {Array.from({ length: settings.countersCount }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>Counter #{n}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => navigate('/stock')}>
            <Plus className="w-3.5 h-3.5" /> Receive Stock
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/purchases')}>
            <Truck className="w-3.5 h-3.5" /> Raise PO
          </Button>
          <Button size="sm" variant="danger" onClick={() => navigate('/pos')}>
            <ScanLine className="w-3.5 h-3.5" /> Open POS Checkout
          </Button>
        </div>
      </div>

      {/* KPI Strip (6 product-specific metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <button
          onClick={() => navigate('/pos')}
          className="text-left group cursor-pointer"
        >
          <Card className="p-3.5 hover:border-forest-600 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Checkout Sales</span>
              <ScanLine className="w-4 h-4 text-forest-700" />
            </div>
            <div className="font-display font-bold text-lg text-stone-900 dark:text-white mt-1.5 tabular-nums">
              {cur(metrics.totalSales)}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center justify-between">
              <span>{metrics.completedCount} posted bills</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </Card>
        </button>

        <button onClick={() => navigate('/reports')} className="text-left group cursor-pointer">
          <Card className="p-3.5 hover:border-forest-600 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Avg Basket Size</span>
              <ShoppingBasket className="w-4 h-4 text-forest-700" />
            </div>
            <div className="font-display font-bold text-lg text-stone-900 dark:text-white mt-1.5 tabular-nums">
              {cur(metrics.avgBasket)}
            </div>
            <div className="text-[11px] text-stone-500 mt-1">
              {metrics.avgItemsPerBasket} units / bill • {metrics.heldCarts} held
            </div>
          </Card>
        </button>

        <button onClick={() => navigate('/returns')} className="text-left group cursor-pointer">
          <Card className="p-3.5 hover:border-fresh-red-600 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Cash Variances</span>
              <Banknote className="w-4 h-4 text-fresh-red-600" />
            </div>
            <div className={`font-display font-bold text-lg mt-1.5 tabular-nums ${metrics.cashVarianceTotal < 0 ? 'text-fresh-red-600' : 'text-stone-900 dark:text-white'}`}>
              {cur(metrics.cashVarianceTotal)}
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
              {metrics.varianceReviewCount} shift(s) awaiting review
            </div>
          </Card>
        </button>

        <button onClick={() => navigate('/promotions')} className="text-left group cursor-pointer">
          <Card className="p-3.5 hover:border-forest-600 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Promotions</span>
              <Tag className="w-4 h-4 text-forest-700" />
            </div>
            <div className="font-display font-bold text-lg text-stone-900 dark:text-white mt-1.5 tabular-nums">
              {metrics.activePromos} Active
            </div>
            <div className="text-[11px] text-stone-500 mt-1">
              {cur(metrics.totalDiscounts)} saved in bills
            </div>
          </Card>
        </button>

        <button onClick={() => navigate('/stock')} className="text-left group cursor-pointer">
          <Card className="p-3.5 hover:border-fresh-red-600 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Expiry & Low Stock</span>
              <AlertTriangle className="w-4 h-4 text-fresh-red-600" />
            </div>
            <div className="font-display font-bold text-lg text-fresh-red-600 mt-1.5 tabular-nums">
              {metrics.expiredBatches.length} Exp / {metrics.lowStockProducts.length} Low
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
              {metrics.nearExpiryBatches.length} near-expiry batch(es)
            </div>
          </Card>
        </button>

        <button onClick={() => navigate('/stock')} className="text-left group cursor-pointer">
          <Card className="p-3.5 hover:border-amber-500 transition-colors h-full">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Stock Discrepancies</span>
              <Boxes className="w-4 h-4 text-amber-600" />
            </div>
            <div className="font-display font-bold text-lg text-stone-900 dark:text-white mt-1.5 tabular-nums">
              {metrics.discrepancyBatches.length} Open
            </div>
            <div className="text-[11px] text-stone-500 mt-1">
              Physical count variance queue
            </div>
          </Card>
        </button>
      </div>

      {/* Live Counter Lanes Status Bar */}
      <Card className="p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="font-display font-bold text-sm text-stone-900 dark:text-white">
            Live Checkout Counters
          </h2>
          <button
            onClick={() => navigate('/returns')}
            className="text-xs font-medium text-forest-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Manage Shifts & Closeout →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {Array.from({ length: settings.countersCount }, (_, i) => i + 1).map((num) => {
            const openShift = registerShifts.find((s) => s.counterNo === num && s.status === 'open');
            const held = sales.filter((s) => s.counterNo === num && s.status === 'held').length;
            return (
              <div
                key={num}
                className="rounded-lg border border-border-warm dark:border-stone-700 bg-cream/50 dark:bg-stone-900/40 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-display font-bold text-sm">Counter #{num}</span>
                    {openShift ? (
                      <Badge tone="green">OPEN</Badge>
                    ) : (
                      <Badge tone="slate">IDLE</Badge>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {openShift
                      ? `${openShift.cashierName} • ${openShift.receiptsCount} bills`
                      : 'No active shift'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xs font-bold tabular-nums">
                    {openShift ? cur(openShift.expectedCash) : '—'}
                  </div>
                  <div className="text-[10px] text-stone-400">
                    {held > 0 ? `${held} held cart` : openShift ? 'expected drawer' : 'open in Returns'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Main Analytics + Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Daily Sales Trend */}
        <Card className="lg:col-span-2 p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display font-bold text-sm">Checkout Sales & Promo Savings</h2>
              <p className="text-[11px] text-stone-500">Derived directly from posted local POS receipts</p>
            </div>
            <button
              onClick={() => navigate('/reports')}
              className="text-xs font-medium text-forest-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Full Reports
            </button>
          </div>
          {salesChartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-stone-400">
              No sales data for the selected filter.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesChartData} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(val: number) => cur(val)}
                    contentStyle={{ borderRadius: 10, fontSize: 12 }}
                  />
                  <Bar dataKey="sales" name="Checkout Sales" fill="#165330" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="discounts" name="Promo Savings" fill="#c82333" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Payment Mix Donut */}
        <Card className="p-4 flex flex-col">
          <div className="mb-2">
            <h2 className="font-display font-bold text-sm">Payment Mode Mix (Demo)</h2>
            <p className="text-[11px] text-stone-500">Simulated local tender records</p>
          </div>
          {paymentMixData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-stone-400">No payments yet</div>
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMixData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={2}
                    >
                      {paymentMixData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => cur(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2">
                {paymentMixData.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span>{entry.name}</span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">{cur(entry.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Bottom: Exceptions & Work Queue + Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-display font-bold text-sm mb-3">Pending Approvals & Exception Queue</h2>
          <div className="space-y-2">
            {metrics.expiredBatches.map((b) => (
              <button
                key={b.id}
                onClick={() => navigate(`/stock?highlight=${b.id}`)}
                className="w-full p-2.5 rounded-lg border border-red-200 bg-red-50/70 dark:bg-red-950/30 dark:border-red-900/50 flex items-center justify-between text-left hover:bg-red-50 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-red-800 dark:text-red-300">
                    Expired Batch Blocked: {b.batchCode} ({b.available} units)
                  </div>
                  <div className="text-[11px] text-red-600/80 dark:text-red-400">
                    {b.location} • Expired {formatDate(b.expiryDate)}
                  </div>
                </div>
                <Badge tone="red">Quarantine</Badge>
              </button>
            ))}

            {metrics.discrepancyBatches.map((b) => (
              <button
                key={b.id}
                onClick={() => navigate(`/stock?highlight=${b.id}`)}
                className="w-full p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-900/50 flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                    Count Variance: {b.batchCode} ({b.variance && b.variance > 0 ? '+' : ''}{b.variance})
                  </div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                    System: {b.available} • Counted: {b.countedQty}
                  </div>
                </div>
                <Badge tone="amber">Review</Badge>
              </button>
            ))}

            {metrics.pendingReturns.map((r) => (
              <button
                key={r.id}
                onClick={() => navigate('/returns')}
                className="w-full p-2.5 rounded-lg border border-border-warm dark:border-stone-700 bg-cream/60 dark:bg-stone-900/40 flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-forest-700" />
                    Return {r.returnNo}: {r.itemName} (×{r.qty})
                  </div>
                  <div className="text-[11px] text-stone-500">Against {r.receiptNo} • {r.reason}</div>
                </div>
                <Badge tone="blue">{cur(r.refundAmount)}</Badge>
              </button>
            ))}

            {metrics.pendingPos.map((po) => (
              <button
                key={po.id}
                onClick={() => navigate('/purchases')}
                className="w-full p-2.5 rounded-lg border border-border-warm dark:border-stone-700 bg-cream/60 dark:bg-stone-900/40 flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-forest-700" />
                    PO Approval: {po.poNo}
                  </div>
                  <div className="text-[11px] text-stone-500">Due {formatDate(po.dueDate)} • {po.lines.length} line(s)</div>
                </div>
                <Badge tone="amber">{cur(po.grandTotal)}</Badge>
              </button>
            ))}

            {metrics.expiredBatches.length === 0 &&
              metrics.discrepancyBatches.length === 0 &&
              metrics.pendingReturns.length === 0 &&
              metrics.pendingPos.length === 0 && (
                <div className="py-8 text-center text-xs text-stone-500 flex flex-col items-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>All caught up — zero pending exceptions!</span>
                </div>
              )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-sm">Recent Store Activity</h2>
            <span className="text-[11px] text-stone-400">Audit trail</span>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {activityLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-2.5 text-xs pb-2.5 border-b border-border-warm/70 dark:border-stone-800 last:border-0"
              >
                <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-stone-800 dark:text-stone-200 leading-snug">{log.summary}</p>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    {log.actor} • {formatDateTime(log.timestamp)}
                    {log.entityRef && <span className="ml-1.5 font-mono text-forest-700 dark:text-emerald-400">[{log.entityRef}]</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
