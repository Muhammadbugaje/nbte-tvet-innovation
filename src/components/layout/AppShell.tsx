// ============================================================================
// NBTE TVET Innovation — App Shell
// Sidebar + Topbar layout (from NBTE QA base.html pattern)
// Uses NBTE CSS classes verbatim: .app-shell, .app-main, .app-content, .app-footer
// ============================================================================

import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ImpersonationBanner } from './ImpersonationBanner';
import { PageTransition } from '../motion/PageTransition';
import { Link } from 'react-router-dom';
import { useAuthUser, useImpersonator } from '../../store/authStore';

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const user = useAuthUser();
  const imp = useImpersonator();

  return (
    <div className="app-shell">
      <aside
        className={`app-sidebar-backdrop ${sidebarOpen ? 'visible' : 'hidden'}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="app-main">
        <ImpersonationBanner />
        <Topbar onMenuToggle={() => setSidebarOpen((open) => !open)} />
        {user?.must_change_password && !imp && (
          <div className="pw-due" role="status">
            <span>An administrator set a temporary password for you. Choose your own to keep your account safe.</span>
            <Link to="/account?tab=security" className="btn btn-sm btn-primary">Choose a password</Link>
          </div>
        )}

        <main className="app-content m-page" id="app-content" tabIndex={-1}>
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>

        <footer className="app-footer">
          <span>
            © {new Date().getFullYear()} National Board for Technical Education · TVET
            Innovation Portal
          </span>
        </footer>
      </div>
    </div>
  );
}

export default AppShell;
