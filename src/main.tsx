import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/AppErrorBoundary.tsx';
import PWAInstallPrompt from './components/PWAInstallPrompt.tsx';
import './index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Hi Photos could not find the root element to mount the app.');
}

createRoot(rootElement).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
      <PWAInstallPrompt />
    </AppErrorBoundary>
  </StrictMode>,
);
