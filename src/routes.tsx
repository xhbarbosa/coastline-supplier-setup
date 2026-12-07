import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Board } from './features/retailer/Board';
import { RetailerShell } from './features/retailer/RetailerShell';
import { SupplierDetail } from './features/retailer/SupplierDetail';
import { LinkMessage, SetupShell } from './features/supplier/SetupShell';
import { TrackOrder } from './features/supplier/TrackOrder';
import { LoginPage } from './features/auth/LoginPage';
import { RequireAuth } from './features/auth/session';
import { StoreProvider } from './store/StoreProvider';
import { useStore } from './store/useStore';
import { currentStep, visibleSteps } from './store/selectors';
import { fmtDate } from './lib/time';
import type { ReactNode } from 'react';
import { useTheme } from './lib/theme';

/** /invite/<token> → the step the supplier should be on */
function SetupRedirect() {
  const { token } = useParams();
  const { state } = useStore();
  const s = state.suppliers[0];
  if (!s) return null;
  const step = currentStep(s) ?? visibleSteps(s).at(-1)!;
  return <Navigate to={`/invite/${token}/${step.id}`} replace />;
}

/** A declined supplier's link (and any teammate link) only says the setup is closed. */
function DeclinedGate({ children }: { children: ReactNode }) {
  const { state } = useStore();
  const s = state.suppliers[0];
  if (s?.stage !== 'declined') return <>{children}</>;
  const dana = state.retailer.user;
  return (
    <LinkMessage title="This setup is closed">
      Coastline Living closed {s.name}'s supplier setup on {fmtDate(s.declined?.at ?? state.now)}, so there's nothing left to do here.
      {' '}If you have questions, write to {dana.name} at {dana.email}.
    </LinkMessage>
  );
}

/** What the supplier opens from the invite email: no login, the token is the key. */
function SupplierApp() {
  const { token } = useParams();
  useTheme('coast');
  return (
    <StoreProvider mode={{ kind: 'supplier', token: token! }}>
      <DeclinedGate>
        <Routes>
          <Route index element={<SetupRedirect />} />
          <Route path="track/:po" element={<TrackOrder />} />
          {/* the link a supplier sends a teammate: only the steps they picked */}
          <Route path="t/:shareId" element={<SetupShell />} />
          <Route path="t/:shareId/:stepId" element={<SetupShell />} />
          <Route path=":stepId" element={<SetupShell />} />
        </Routes>
      </DeclinedGate>
    </StoreProvider>
  );
}

function RetailerApp() {
  useTheme('flx');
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
