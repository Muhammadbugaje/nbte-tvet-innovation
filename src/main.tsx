import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { initPreferences, usePreferences } from './store/preferencesStore';
import './index.css';
import { startMicroInteractions } from './utils/micro';
import { API_ENABLED } from './data/config';
import { loadRuntimeConfig } from './data/runtimeConfig';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes
      retry: 1,
    },
  },
});

async function start() {
  // API mode: learn which backend to use (public/app-config.json) before anything calls it.
  if (API_ENABLED) await loadRuntimeConfig();
  initPreferences();
  startMicroInteractions();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <Motion>
          <App />
        </Motion>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

/** framer-motion follows the OS "reduce motion" setting, or the person's own preference. */
function Motion({ children }: { children: React.ReactNode }) {
  const prefs = usePreferences();
  return <MotionConfig reducedMotion={prefs.reduce_motion ? 'always' : 'user'}>{children}</MotionConfig>;
}

void start();
