import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Board } from './features/retailer/Board';
import { RetailerShell } from './features/retailer/RetailerShell';
import { SupplierDetail } from './features/retailer/SupplierDetail';
import { SetupShell } from './features/supplier/SetupShell';
import { useStore } from './store/useStore';
import { currentStep, visibleSteps } from './store/selectors';

function SetupRedirect() {
  const { supplierId } = useParams();
  const { state } = useStore();
  const s = state.suppliers.find((x) => x.id === supplierId);
  if (!s) return <Navigate to="/coastline" replace />;
  const step = currentStep(s) ?? visibleSteps(s).at(-1)!;
  return <Navigate to={`/setup/${s.id}/${step.id}`} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/coastline" replace />} />
      <Route path="/coastline" element={<RetailerShell />}>
        <Route index element={<Board />} />
        <Route path="invite" element={<Board inviteOpen />} />
        <Route path="suppliers/:id" element={<SupplierDetail />} />
      </Route>
      <Route path="/setup/:supplierId" element={<SetupRedirect />} />
      <Route path="/setup/:supplierId/:stepId" element={<SetupShell />} />
      <Route path="*" element={<Navigate to="/coastline" replace />} />
    </Routes>
  );
}
