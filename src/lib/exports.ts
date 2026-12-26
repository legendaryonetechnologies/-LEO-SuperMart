import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CheckoutSale, StoreSettings } from '@/types/domain';
import { formatCurrency, formatDateTime } from './utils';

export function exportToCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTableToPdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][],
  settings: StoreSettings,
  filename: string
): void {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(14);
  doc.setTextColor(20, 83, 45);
  doc.text(settings.businessName, 14, 15);
  doc.setFontSize(9);
  doc.setTextColor(80);
  doc.text(`${settings.branchName} • ${settings.cityState} | ${settings.gstinDemo}`, 14, 21);

  doc.setFontSize(12);
  doc.setTextColor(28, 25, 23);
  doc.text(title, 14, 30);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${subtitle} • Generated ${formatDateTime(new Date().toISOString())}`, 14, 36);

  autoTable(doc, {
    startY: 42,
    head: [columns],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [20, 83, 45], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(130);
    doc.text(
      `Powered by Legendary One • LEO SuperMart Demo (Frontend-only simulated records) — Page ${i} of ${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportReceiptPdf(sale: CheckoutSale, settings: StoreSettings): void {
  const doc = new jsPDF({ unit: 'mm', format: [80, Math.max(145, 95 + sale.lines.length * 10)] });
  let y = 10;
  doc.setFontSize(11);
  doc.setTextColor(20, 83, 45);
  doc.text(settings.businessName, 40, y, { align: 'center' });
  y += 4.5;
  doc.setFontSize(7);
  doc.setTextColor(60);
  doc.text(settings.branchName, 40, y, { align: 'center' });
  y += 3.5;
  doc.text(`${settings.address}, ${settings.cityState}`, 40, y, { align: 'center' });
  y += 3.5;
  doc.text(`Ph: ${settings.phone} | ${settings.gstinDemo}`, 40, y, { align: 'center' });
  y += 4;
  doc.text('------------------------------------------', 40, y, { align: 'center' });
  y += 4;
  doc.setTextColor(0);
  doc.text(`Receipt: ${sale.receiptNo}`, 6, y);
  doc.text(`Ctr #${sale.counterNo}`, 74, y, { align: 'right' });
  y += 3.5;
  doc.text(`Date: ${formatDateTime(sale.createdAt)}`, 6, y);
  y += 3.5;
  doc.text(`Cashier: ${sale.cashierName}`, 6, y);
  if (sale.customerName) {
    y += 3.5;
    doc.text(`Member: ${sale.customerName}`, 6, y);
  }
  y += 3;
  doc.text('------------------------------------------', 40, y, { align: 'center' });
  y += 4;

  for (const line of sale.lines) {
    doc.setFontSize(7);
    doc.text(line.name.slice(0, 32), 6, y);
    y += 3.2;
    const qtyStr = `${line.qty} ${line.packUnit} × ${formatCurrency(line.unitPrice, settings.currency, settings.currencySymbol)}`;
    doc.setTextColor(80);
    doc.text(qtyStr, 6, y);
    doc.setTextColor(0);
    doc.text(formatCurrency(line.lineTotal, settings.currency, settings.currencySymbol), 74, y, { align: 'right' });
    y += 4;
  }

  doc.text('------------------------------------------', 40, y, { align: 'center' });
  y += 4;
  doc.setFontSize(7.5);
  doc.text('Subtotal:', 6, y);
  doc.text(formatCurrency(sale.subtotal, settings.currency, settings.currencySymbol), 74, y, { align: 'right' });
  y += 3.8;
  if (sale.discountTotal > 0) {
    doc.setTextColor(200, 35, 51);
    doc.text('Promo Savings:', 6, y);
    doc.text(`-${formatCurrency(sale.discountTotal, settings.currency, settings.currencySymbol)}`, 74, y, { align: 'right' });
    doc.setTextColor(0);
    y += 3.8;
  }
  doc.text('GST (Simulated):', 6, y);
  doc.text(formatCurrency(sale.taxTotal, settings.currency, settings.currencySymbol), 74, y, { align: 'right' });
  y += 4.5;
  doc.setFontSize(9.5);
  doc.text('TOTAL:', 6, y);
  doc.text(formatCurrency(sale.grandTotal, settings.currency, settings.currencySymbol), 74, y, { align: 'right' });
  y += 4.5;
  doc.setFontSize(7);
  doc.text(`Mode: ${sale.paymentMethod.replace(/_/g, ' ').toUpperCase()} (Demo)`, 6, y);
  y += 3.5;
  doc.text(`Paid: ${formatCurrency(sale.amountTendered, settings.currency, settings.currencySymbol)}  Change: ${formatCurrency(sale.changeDue, settings.currency, settings.currencySymbol)}`, 6, y);
  y += 4;
  if (sale.pointsEarned > 0 || sale.pointsRedeemed > 0) {
    doc.text(`Loyalty: +${sale.pointsEarned} earned / -${sale.pointsRedeemed} redeemed`, 6, y);
    y += 4;
  }
  doc.setTextColor(100);
  doc.text(settings.receiptFooter, 40, y, { align: 'center' });
  y += 4;
  doc.setFontSize(6.2);
  doc.text('Powered by Legendary One • Simulated Demo Receipt', 40, y, { align: 'center' });

  doc.save(`${sale.receiptNo}.pdf`);
}

export function downloadJsonBackup(data: unknown, filename = 'leo-supermart-backup.json'): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
