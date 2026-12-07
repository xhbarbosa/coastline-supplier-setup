import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Board } from './features/retailer/Board';
import { RetailerShell } from './features/retailer/RetailerShell';
import { SupplierDetail } from './features/retailer/SupplierDetail';
import { SetupShell } from './features/supplier/SetupShell';
import { TrackOrder } from './features/supplier/TrackOrder';
import { LoginPage } from './features/auth/LoginPage';
import { RequireAuth } from './features/auth/session';
import { StoreProvider } from './store/StoreProvider';
import { useStore } from './store/useStore';
import { currentStep, visibleSteps } from './store/selectors';

/** /invite/<token> → the step the supplier should be on */
function SetupRedirect() {
  const { token } = useParams();
  const { state } = useStore();
  const s = state.suppliers[0];
  if (!s) return null;
  const step = currentStep(s) ?? visibleSteps(s).at(-1)!;
  return <Navigate to={`/invite/${token}/${step.id}`} replace />;
}

/** What the supplier opens from the invite email: no login, the token is the key. */
function SupplierApp() {
  const { token } = useParams();
  return (
    <StoreProvider mode={{ kind: 'supplier', token: token! }}>
      <Routes>
        <Route index element={<SetupRedirect />} />
        <Route path="track/:po" element={<TrackOrder />} />
        {/* the link a supplier sends a teammate: only the steps they picked */}
        <Route path="t/:shareId" element={<SetupShell />} />
        <Route path="t/:shareId/:stepId" element={<SetupShell />} />
        <Route path=":stepId" element={<SetupShell />} />
      </Routes>
    </StoreProvider>
  );
}

function RetailerApp() {
  return (
    <RequireAuth>
      {(session) => (
        <StoreProvider mode={{ kind: 'retailer', userId: session.user.id }}>
          <Routes>
            <Route element={<RetailerShell />}>
              <Route index element={<Board />} />
              <Route path="invite" element={<Board inviteOpen />} />
              <Route path="suppliers/:id" element={<SupplierDetail />} />
            </Route>
          </Routes>
        </StoreProvider>
      )}
    </RequireAuth>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/invite/:token/*" element={<SupplierApp />} />
      <Route path="/coastline/*" element={<RetailerApp />} />
      <Route path="*" element={<Navigate to="/coastline" replace />} />
    </Routes>
  );
}
