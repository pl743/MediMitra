import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ToastList } from '../components/PharmacyDialogs.jsx';
import { PharmacyOverviewSection } from '../components/pharmacy/PharmacyOverviewSection.jsx';
import { PrescriptionOrdersSection } from '../components/pharmacy/PrescriptionOrdersSection.jsx';
import { MedicineInventorySection } from '../components/pharmacy/MedicineInventorySection.jsx';
import { StockManagementSection } from '../components/pharmacy/StockManagementSection.jsx';
import { BatchExpirySection } from '../components/pharmacy/BatchExpirySection.jsx';
import { LowStockAlertsSection } from '../components/pharmacy/LowStockAlertsSection.jsx';
import { DispensingHistorySection } from '../components/pharmacy/DispensingHistorySection.jsx';
import { PurchaseRequestsSection } from '../components/pharmacy/PurchaseRequestsSection.jsx';
import { PharmacyActivitySection } from '../components/pharmacy/PharmacyActivitySection.jsx';
import { getSocket } from '../services/socket.js';

export function PharmacyStaffPortalPage() {
  const location = useLocation();
  const [toasts, setToasts] = useState([]);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, ...toast }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const handleEvent = () => {
      setRefreshSignal((s) => s + 1);
    };
    socket.on('pharmacy:event', handleEvent);
    return () => {
      socket.off('pharmacy:event', handleEvent);
    };
  }, []);

  const path = location.pathname.replace(/^\/pharmacy\/?/, '');
  const section = path || 'overview';

  return (
    <>
      {section === 'overview' && <PharmacyOverviewSection refreshSignal={refreshSignal} />}
      {section === 'orders' && <PrescriptionOrdersSection onToast={pushToast} refreshSignal={refreshSignal} />}
      {section === 'inventory' && <MedicineInventorySection onToast={pushToast} refreshSignal={refreshSignal} />}
      {section === 'stock' && <StockManagementSection onToast={pushToast} refreshSignal={refreshSignal} />}
      {section === 'batches' && <BatchExpirySection onToast={pushToast} refreshSignal={refreshSignal} />}
      {section === 'low-stock' && <LowStockAlertsSection refreshSignal={refreshSignal} />}
      {section === 'dispensing' && <DispensingHistorySection refreshSignal={refreshSignal} />}
      {section === 'purchase-requests' && <PurchaseRequestsSection onToast={pushToast} refreshSignal={refreshSignal} />}
      {section === 'activity' && <PharmacyActivitySection refreshSignal={refreshSignal} />}

      <ToastList onDismiss={dismissToast} toasts={toasts} />
    </>
  );
}
