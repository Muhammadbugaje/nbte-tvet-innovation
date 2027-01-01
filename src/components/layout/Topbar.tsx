// ============================================================================
// NBTE TVET Innovation — Topbar
// Pattern from NBTE QA templates/partials/topbar.html
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { auth, useAuthUser } from '../../store/authStore';
import { ThemeToggle } from './ThemeToggle';
import { usePreferences } from '../../store/preferencesStore';
import { playChime } from '../../utils/chime';
import { RoleSwitcher } from './RoleSwitcher';
import {
  markAllNotificationsRead,
  markNotificationRead,
  usePortalData,
} from '../../store/portalStore';
import { AnimatePresence, motion } from 'framer-motion';
import { popover } from '../ui/motion';

function pageTitle(pathname: string): string {
  if (pathname === '/' || pathname.startsWith('/dashboard')) return 'Home';
  if (pathname.startsWith('/projects/submit')) return 'Submit Project';
  if (pathname.startsWith('/projects/')) return 'Project Details';
  if (pathname.startsWith('/projects')) return 'Projects';
  if (pathname.startsWith('/institutions')) return 'Institutions';
  if (pathname.startsWith('/reviews')) return 'Reviews';
  if (pathname.startsWith('/assignments')) return 'Assignment queue';
  if (pathname.startsWith('/enquiries')) return 'Enquiries';
  if (pathname.startsWith('/publications/')) return 'Publication package';
  if (pathname.startsWith('/publications')) return 'Public showcase';
  if (pathname.startsWith('/users')) return 'Users';
  if (pathname.startsWith('/notifications')) return 'Notifications';
  if (pathname.startsWith('/permissions')) return 'Permissions';
  if (pathname.startsWith('/request-types')) return 'Request types';
  if (pathname.startsWith('/categories')) return 'Categories';
  if (pathname.startsWith('/rules')) return 'Business rules';
  if (pathname.startsWith('/settings/import-export')) return 'Import & Export';
  if (pathname.startsWith('/settings')) return 'Settings';
  if (pathname.startsWith('/guides')) return 'Guides & help';
  if (pathname.startsWith('/account')) return 'My account';
  if (pathname.startsWith('/audit')) return 'Audit log';
  if (pathname.startsWith('/industry-partners')) return 'Industry partners';
  return 'Portal';
}

interface TopbarProps {
  onMenuToggle: () => void;
}

export function Topbar({ onMenuToggle }: TopbarProps) {
  const user = useAuthUser();
  const navigate = useNavigate();
  const location = useLocation();
  const data = usePortalData();
  const bellRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const title = pageTitle(location.pathname);

  const notifications = user
    ? data.notifications
        .filter((n) => n.audience === 'all' || n.audience === user.role)
        .map((n) => ({ ...n, read: n.read_by.includes(user.id) }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 8)
    : [];
  const unread = notifications.filter((n) => !n.read).length;
  const prefs = usePreferences();
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    if (lastUnread.current !== null && unread > lastUnread.current && prefs.notifications.sound) playChime();
    lastUnread.current = unread;
  }, [unread, prefs.notifications.sound]);

  const openNotification = (id: string, link?: string) => {
    if (user) markNotificationRead(id, user.id);
    setBellOpen(false);
    if (link) navigate(link, { replace: true });
    else navigate('/notifications', { replace: true });
  };

  const closeDropdowns = () => {
    setMenuOpen(false);
    setBellOpen(false);
  };

  // A new identity (sign-in, act-as, return) closes any open menu.
  useEffect(() => {
    setMenuOpen(false);
    setBellOpen(false);
  }, [user?.id]);

  // Click outside closes dropdowns.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const handleLogout = () => {
    auth.logout();
    setMenuOpen(false);
    navigate('/login', { replace: true });
  };

  return (
    <header className="app-topbar">
      <button
        className="app-topbar-btn mobile-only"
        type="button"
        aria-label="Open navigation menu"
        onClick={onMenuToggle}
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      <div className="app-topbar-title" data-tour="topbar-breadcrumb">
        <span className="app-topbar-crumb">
          <NavLink to="/dashboard" className="topbar-brand">
            NBTE
          </NavLink>
          <span aria-hidden="true">/</span>
          <strong>{title}</strong>
        </span>
      </div>

      <div className="app-topbar-actions">
        <ThemeToggle />

        {user && (
          <div className="notification-wrap" ref={bellRef}>
            <button
              type="button"
              className="app-topbar-btn notification-btn"
              aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
              aria-expanded={bellOpen}
              onClick={(e) => { e.stopPropagation(); setBellOpen((open) => !open); }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unread > 0 && <span className="notification-dot">{unread > 9 ? '9+' : unread}</span>}
            </button>
            <AnimatePresence>
            {bellOpen && (
              <motion.div className="dropdown notification-menu glass-anim" variants={popover} initial="hidden" animate="shown" exit="gone" style={{ transformOrigin: 'top right' }}>
                <div className="dropdown-header notification-menu__head">
                  <strong>Notifications</strong>
                </div>
                <div className="dropdown-sep" />
                {notifications.length === 0 && (
                  <p className="notification-empty">Nothing new right now.</p>
                )}
                {notifications.map((notification) => (
                  <button
                    type="button"
                    key={notification.id}
                    className={`notification-item ${notification.read ? '' : 'is-unread'} tone-${notification.tone}`}
                    onClick={(e) => { e.stopPropagation(); openNotification(notification.id, notification.link); }}
                  >
                    <span className="notification-item__dot" aria-hidden="true" />
                    <span>
                      <strong>{notification.title}</strong>
                      <span>{notification.body}</span>
                      <small>
                        {new Date(notification.created_at).toLocaleString('en-NG', {
                          day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                        })}
                      </small>
                    </span>
                  </button>
                ))}
                <div className="dropdown-sep" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={(e) => { e.stopPropagation(); user && markAllNotificationsRead(user.role, user.id); setBellOpen(false); }}
                >
                  Mark all read
                </button>
                <NavLink
                  to="/notifications"
                  className="dropdown-item"
                  onClick={(e) => { e.stopPropagation(); setBellOpen(false); }}
                >
                  View all notifications
                </NavLink>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        )}

        {user && (
          <div className="app-user" ref={userRef} style={{ position: 'relative' }} data-tour="account-menu">
            <button
              className="app-user-trigger"
              type="button"
              aria-expanded={menuOpen}
              aria-label="Account menu"
              onClick={(e) => { e.stopPropagation(); setMenuOpen((open) => !open); }}
            >
              <span className="app-user-avatar">
                {user.full_name.charAt(0).toUpperCase()}
              </span>
              <span className="app-user-name">{user.full_name}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            <AnimatePresence>
            {menuOpen && (
              <motion.div className="dropdown glass-anim" id="user-menu" style={{ position: 'absolute', right: 0, transformOrigin: 'top right' }} variants={popover} initial="hidden" animate="shown" exit="gone">
                <div className="dropdown-header">
                  <strong>{user.full_name}</strong>
                  <span className="muted">{user.email}</span>
                  <span
                    className="badge badge-info"
                    style={{ fontSize: '0.6875rem', marginLeft: '0.5rem' }}
                  >
                    {user.role.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="dropdown-sep" />

                <NavLink
                  to="/account"
                  className="dropdown-item"
                  onClick={() => setMenuOpen(false)}
                >
                  My account
                </NavLink>
                {user.role === 'superadmin' && (
                  <NavLink
                    to="/settings"
                    className="dropdown-item"
                    onClick={() => setMenuOpen(false)}
                  >
                    System settings
                  </NavLink>
                )}
                {user.role === 'institution_desk_officer' && (
                  <NavLink
                    to="/projects/submit"
                    className="dropdown-item"
                    onClick={() => setMenuOpen(false)}
                  >
                    Submit Project
                  </NavLink>
                )}

                <div className="dropdown-sep" />

                <RoleSwitcher />

                <div className="dropdown-sep" />

                <button type="button" onClick={handleLogout} className="dropdown-item danger">
                  Sign out
                </button>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </header>
  );
}

export default Topbar;
