import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useSuperMartStore } from '@/store/useSuperMartStore';
import { exportTableToPdf, exportToCsv, exportToExcel } from '@/lib/exports';
import { formatCurrency, formatDate, roundCurrency } from '@/lib/utils';
import { Button, Card, Badge } from '@/components/ui/Primitives';

export function ReportsPage() {
  const {
    products,
    stockBatches,
    sales,
    registerShifts,
    returns,
    settings,
    pushToast,
  } = useSuperMartStore();

  const [reportTab, setReportTab] = useState<'sales' | 'inventory' | 'cash'>('sales');
  const [counterFilter, setCounterFilter] = useState<'all' | number>('all');

  const cur = (n: number) => formatCurrency(n, settings.currency, settings.currencySymbol);

  const postedSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          s.status !== 'held' &&
          s.status !== 'voided' &&
          (counterFilter === 'all' || s.counterNo === counterFilter)
      ),
    [sales, counterFilter]
  );

  const categoryRevenue = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of postedSales) {
      for (const l of s.lines) {
        const prod = products.find((p) => p.id === l.productId);
        const cat = prod?.category ?? 'Other';
        map.set(cat, roundCurrency((map.get(cat) ?? 0) + l.lineTotal));
      }
    }
    return Array.from(map.entries())
      .map(([category, revenue]) => ({ category, revenue }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [postedSales, products]);

  const totals = useMemo(() => {
    const revenue = roundCurrency(postedSales.reduce((a, s) => a + s.grandTotal, 0));
    const discounts = roundCurrency(postedSales.reduce((a, s) => a + s.discountTotal, 0));
    const tax = roundCurrency(postedSales.reduce((a, s) => a + s.taxTotal, 0));
    const refunds = roundCurrency(
      returns.filter((r) => r.status === 'completed').reduce((a, r) => a + r.refundAmount, 0)
    );
    const inventoryValue = roundCurrency(
      stockBatches
        .filter((b) => b.status !== 'archived' && b.status !== 'expired')
        .reduce((a, b) => a + b.available * b.unitCostSnapshot, 0)
    );
    const expiredLoss = roundCurrency(
      stockBatches
        .filter((b) => b.status === 'expired')
        .reduce((a, b) => a + b.available * b.unitCostSnapshot, 0)
    );
    return { revenue, discounts, tax, refunds, inventoryValue, expiredLoss };
  }, [postedSales, returns, stockBatches]);

  const handleExport = (formatType: 'csv' | 'xlsx' | 'pdf') => {
    if (reportTab === 'sales') {
      const rows = postedSales.map((s) => ({
        Receipt: s.receiptNo,
        Counter: s.counterNo,
        Cashier: s.cashierName,
        Mode: s.paymentMethod,
        Subtotal: s.subtotal,
        Discount: s.discountTotal,
        GST: s.taxTotal,
        Total: s.grandTotal,
        Status: s.status,
      }));
      if (formatType === 'csv') exportToCsv('leo-sales-report.csv', rows);
      else if (formatType === 'xlsx') exportToExcel('leo-sales-report.xlsx', 'Sales', rows);
      else {
        exportTableToPdf(
          'Checkout Sales Report',
          `Filter: ${counterFilter === 'all' ? 'All Counters' : `Counter #${counterFilter}`}`,
          ['Receipt', 'Ctr', 'Cashier', 'Mode', 'Discount', 'GST', 'Total', 'Status'],
          rows.map((r) => [r.Receipt, r.Counter, r.Cashier, r.Mode, cur(r.Discount), cur(r.GST), cur(r.Total), r.Status]),
          settings,
          'leo-sales-report.pdf'
        );
      }
    } else if (reportTab === 'inventory') {
      const rows = stockBatches.map((b) => {
        const p = products.find((x) => x.id === b.productId);
        return {
          Batch: b.batchCode,
          SKU: p?.sku ?? b.productId,
          Location: b.location,
          Expiry: b.expiryDate ?? 'N/A',
          Available: b.available,
          CostValue: roundCurrency(b.available * b.unitCostSnapshot),
          Status: b.status,
        };
      });
      if (formatType === 'csv') exportToCsv('leo-inventory-valuation.csv', rows);
      else if (formatType === 'xlsx') exportToExcel('leo-inventory-valuation.xlsx', 'Inventory', rows);
      else {
        exportTableToPdf(
          'Stock & Batch Valuation Report',
          'All non-archived batches (cost snapshot)',
          ['Batch', 'SKU', 'Location', 'Expiry', 'Avail', 'Cost Value', 'Status'],
          rows.map((r) => [r.Batch, r.SKU, r.Location, r.Expiry, r.Available, cur(r.CostValue), r.Status]),
          settings,
          'leo-inventory-valuation.pdf'
        );
      }
    } else {
      const rows = registerShifts.map((sh) => ({
        Shift: sh.shiftNo,
        Counter: sh.counterNo,
        Cashier: sh.cashierName,
        Opening: sh.openingCash,
        Expected: sh.expectedCash,
        Counted: sh.countedCash ?? 0,
        Variance: sh.variance ?? 0,
        Status: sh.status,
      }));
      if (formatType === 'csv') exportToCsv('leo-cash-closeout.csv', rows);
      else if (formatType === 'xlsx') exportToExcel('leo-cash-closeout.xlsx', 'CashClose', rows);
      else {
        exportTableToPdf(
          'Cash Closeout & Variance Report',
          'Register shift reconciliations',
          ['Shift', 'Ctr', 'Cashier', 'Opening', 'Expected', 'Counted', 'Variance', 'Status'],
          rows.map((r) => [r.Shift, r.Counter, r.Cashier, cur(r.Opening), cur(r.Expected), cur(r.Counted), cur(r.Variance), r.Status]),
          settings,
          'leo-cash-closeout.pdf'
        );
      }
    }
    pushToast({ title: `Exported ${reportTab} report (${formatType.toUpperCase()})`, variant: 'success' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-xl">Reports & Analytics</h1>
          <p className="text-xs text-stone-500">
            Reconciled from central persisted records. Exports reflect the exact active filter selection.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </Button>
          <Button variant="primary" size="sm" onClick={() => handleExport('pdf')}>
            <FileText className="w-3.5 h-3.5" /> PDF
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] text-stone-500">Gross Posted Sales</div>
          <div className="font-display font-bold text-lg font-mono mt-1">{cur(totals.revenue)}</div>
          <div className="text-[10px] text-stone-400">GST {cur(totals.tax)} • Disc {cur(totals.discounts)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-stone-500">Completed Return Credits</div>
          <div className="font-display font-bold text-lg font-mono text-fresh-red-600 mt-1">{cur(totals.refunds)}</div>
          <div className="text-[10px] text-stone-400">Net: {cur(totals.revenue - totals.refunds)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-stone-500">Sellable Stock Value (Cost)</div>
          <div className="font-display font-bold text-lg font-mono text-forest-800 dark:text-emerald-400 mt-1">{cur(totals.inventoryValue)}</div>
          <div className="text-[10px] text-stone-400">Excludes expired batches</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-stone-500">Expired Write-off Exposure</div>
          <div className="font-display font-bold text-lg font-mono text-fresh-red-600 mt-1">{cur(totals.expiredLoss)}</div>
          <div className="text-[10px] text-stone-400">Quarantine pending</div>
        </Card>
      </div>

      {/* Tabs & Counter Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-cream-dark dark:bg-stone-800 p-1">
          <button onClick={() => setReportTab('sales')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${reportTab === 'sales' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Sales & Category Mix
          </button>
          <button onClick={() => setReportTab('inventory')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${reportTab === 'inventory' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Inventory & Expiry
          </button>
          <button onClick={() => setReportTab('cash')} className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${reportTab === 'cash' ? 'bg-white dark:bg-[#19211d] shadow-xs text-forest-800 dark:text-white' : 'text-stone-600'}`}>
            Cash Closeout Variances
          </button>
        </div>

        {reportTab === 'sales' && (
          <select
            value={counterFilter}
            onChange={(e) => setCounterFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-border-warm-strong bg-white dark:bg-[#19211d]"
          >
            <option value="all">All Counters</option>
            {Array.from({ length: settings.countersCount }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>Counter #{n}</option>
            ))}
          </select>
        )}
      </div>

      {reportTab === 'sales' && (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="font-display font-bold text-sm mb-3">Revenue by Category</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryRevenue} layout="vertical" margin={{ left: 30, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                  <YAxis dataKey="category" type="category" width={125} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => cur(val)} />
                  <Bar dataKey="revenue" name="Sales" fill="#165330" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Receipt</th>
                    <th className="px-3.5 py-2.5">Counter</th>
                    <th className="px-3.5 py-2.5">Mode</th>
                    <th className="px-3.5 py-2.5 text-right">Discount</th>
                    <th className="px-3.5 py-2.5 text-right">GST</th>
                    <th className="px-3.5 py-2.5 text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                  {postedSales.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3.5 py-2 font-mono font-semibold">{s.receiptNo}</td>
                      <td className="px-3.5 py-2">#{s.counterNo}</td>
                      <td className="px-3.5 py-2 uppercase text-[10px] font-mono">{s.paymentMethod.replace(/_/g, ' ')}</td>
                      <td className="px-3.5 py-2 text-right font-mono text-fresh-red-600">{cur(s.discountTotal)}</td>
                      <td className="px-3.5 py-2 text-right font-mono">{cur(s.taxTotal)}</td>
                      <td className="px-3.5 py-2 text-right font-mono font-bold">{cur(s.grandTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {reportTab === 'inventory' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">Batch</th>
                  <th className="px-3.5 py-2.5">SKU</th>
                  <th className="px-3.5 py-2.5">Location</th>
                  <th className="px-3.5 py-2.5">Expiry</th>
                  <th className="px-3.5 py-2.5 text-right">Avail</th>
                  <th className="px-3.5 py-2.5 text-right">Cost Value</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm dark:divide-stone-800">
                {stockBatches.map((b) => {
                  const p = products.find((x) => x.id === b.productId);
                  return (
                    <tr key={b.id}>
                      <td className="px-3.5 py-2 font-mono font-semibold">{b.batchCode}</td>
                      <td className="px-3.5 py-2">{p?.name ?? b.productId}</td>
                      <td className="px-3.5 py-2">{b.location}</td>
                      <td className="px-3.5 py-2">{formatDate(b.expiryDate)}</td>
                      <td className="px-3.5 py-2 text-right font-mono">{b.available}</td>
                      <td className="px-3.5 py-2 text-right font-mono font-semibold">{cur(b.available * b.unitCostSnapshot)}</td>
                      <td className="px-3.5 py-2">
                        <Badge tone={b.status === 'expired' ? 'red' : b.status === 'near_expiry' ? 'amber' : 'green'}>
                          {b.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {reportTab === 'cash' && (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-dark/70 dark:bg-stone-900/60 border-b border-border-warm text-[11px] uppercase text-stone-600">
              <tr>
                <th className="px-3.5 py-2.5">Shift</th>
                <th className="px-3.5 py-2.5">Counter / Cashier</th>
                <th className="px-3.5 py-2.5 text-right">Opening</th>
                <th className="px-3.5 py-2.5 text-right">Expected</th>
                <th className="px-3.5 py-2.5 text-right">Counted</th>
                <th className="px-3.5 py-2.5 text-right">Variance</th>
                <th className="px-3.5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm dark:divide-stone-800">
              {registerShifts.map((sh) => (
                <tr key={sh.id}>
                  <td className="px-3.5 py-2 font-mono font-semibold">{sh.shiftNo}</td>
                  <td className="px-3.5 py-2">#{sh.counterNo} • {sh.cashierName}</td>
                  <td className="px-3.5 py-2 text-right font-mono">{cur(sh.openingCash)}</td>
                  <td className="px-3.5 py-2 text-right font-mono">{cur(sh.expectedCash)}</td>
                  <td className="px-3.5 py-2 text-right font-mono">{sh.countedCash !== undefined ? cur(sh.countedCash) : '—'}</td>
                  <td className={`px-3.5 py-2 text-right font-mono font-bold ${(sh.variance ?? 0) < 0 ? 'text-fresh-red-600' : 'text-emerald-700'}`}>
                    {sh.variance !== undefined ? cur(sh.variance) : '—'}
                  </td>
                  <td className="px-3.5 py-2"><Badge tone={sh.status === 'pending_review' ? 'amber' : 'green'}>{sh.status.replace(/_/g, ' ')}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
