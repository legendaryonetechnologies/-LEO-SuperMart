import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { CataloguePage } from '@/pages/CataloguePage';
import { StockJournalPage } from '@/pages/StockJournalPage';
import { PosCheckoutPage } from '@/pages/PosCheckoutPage';
import { PromotionsPage } from '@/pages/PromotionsPage';
import { PurchasesPage } from '@/pages/PurchasesPage';
import { ReturnsClosePage } from '@/pages/ReturnsClosePage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/catalogue" element={<CataloguePage />} />
          <Route path="/stock" element={<StockJournalPage />} />
          <Route path="/pos" element={<PosCheckoutPage />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/purchases" element={<PurchasesPage />} />
          <Route path="/returns" element={<ReturnsClosePage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
