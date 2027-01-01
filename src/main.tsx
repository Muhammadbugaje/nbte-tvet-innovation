import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { initPreferences, usePreferences } from './store/preferencesStore';
import './index.css';
import { startMicroInteractions } from './utils/micro';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes
      retry: 1,
    },
  },
});

initPreferences();
startMicroInteractions();

/** framer-motion follows the OS "reduce motion" setting, or the person's own preference. */
function Motion({ children }: { children: React.ReactNode }) {
  const prefs = usePreferences();
  return <MotionConfig reducedMotion={prefs.reduce_motion ? 'always' : 'user'}>{children}</MotionConfig>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Motion>
        <App />
      </Motion>
    </QueryClientProvider>
  </React.StrictMode>,
);
