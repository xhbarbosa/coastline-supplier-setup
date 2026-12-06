import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './components/ui';
import { AppRoutes } from './routes';

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ToastProvider>
  );
}
