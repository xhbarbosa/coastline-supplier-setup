import { HashRouter } from 'react-router-dom';
import { StoreProvider } from './store/StoreProvider';
import { ToastProvider } from './components/ui';
import { AppRoutes } from './routes';
import { DemoBar } from './demo/DemoBar';

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <HashRouter>
          <div className="min-h-screen pb-10">
            <AppRoutes />
          </div>
          <DemoBar />
        </HashRouter>
      </ToastProvider>
    </StoreProvider>
  );
}
