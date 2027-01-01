// ============================================================================
// NBTE TVET Innovation — Sidebar Navigation
// NBTE CSS classes verbatim: .pp-side, .pp-nav, .pp-nav__link, .pp-side__brand, etc.
// ============================================================================

import React from 'react';
import { API_ENABLED } from '../../data/config';
import { NavLink } from 'react-router-dom';
import { useAuthUser } from '../../store/authStore';
import { openGuide } from '../../guide/events';
import { motion } from 'framer-motion';
import { spring } from '../ui/motion';

interface NavItem {
  key: string;
  label: string;
  path: string;
  group: string;
  icon: string;
}

const ICONS = {
  home: 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z M9 22V12h6v10',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  institutions:
    'M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-4h6v4 M9 9h.01 M15 9h.01 M9 13h.01 M15 13h.01',
  projects:
    'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  reviews: 'M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  enquiries:
    'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z',
  publications:
    'M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M4 19.5A2.5 2.5 0 0 1 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z',
  settings:
    'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
  permissions:
    'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z M9 12l2 2 4-4',
  categories:
    'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  rules:
    'M9 3h6l1 3h3v16H5V6h3l1-3Z M9 12h6 M9 16h6 M9 8h6',
  requestTypes:
    'M22 12h-6l-2 3h-4l-2-3H2 M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z',
  submit: 'M12 5v14 M5 12h14',
  assignments: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M9 5a3 3 0 0 0 6 0 M9 11h6 M9 15h4',
  audit: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z M9 12l2 2 4-4',
  industryPartners: 'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
};

const NAV_ITEMS: Record<string, NavItem[]> = {
  superadmin: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'institutions', label: 'Institutions', path: '/institutions', group: 'Workspace', icon: ICONS.institutions },
    { key: 'projects', label: 'Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'assignments', label: 'Assignments', path: '/assignments', group: 'Workspace', icon: ICONS.assignments },
    { key: 'reviews', label: 'Reviews', path: '/reviews', group: 'Workspace', icon: ICONS.reviews },
    { key: 'enquiries', label: 'Enquiries', path: '/enquiries', group: 'Workspace', icon: ICONS.enquiries },
    { key: 'publications', label: 'Public showcase', path: '/publications', group: 'Workspace', icon: ICONS.publications },
    { key: 'users', label: 'Users', path: '/users', group: 'Administration', icon: ICONS.users },
    { key: 'industry-partners', label: 'Industry Partners', path: '/industry-partners', group: 'Administration', icon: ICONS.industryPartners },
    { key: 'permissions', label: 'Permissions', path: '/permissions', group: 'Administration', icon: ICONS.permissions },
    { key: 'request-types', label: 'Request types', path: '/request-types', group: 'Administration', icon: ICONS.requestTypes },
    { key: 'categories', label: 'Categories', path: '/categories', group: 'Administration', icon: ICONS.categories },
    { key: 'rules', label: 'Business rules', path: '/rules', group: 'Administration', icon: ICONS.rules },
    { key: 'settings', label: 'Settings', path: '/settings', group: 'System', icon: ICONS.settings },
    ...(API_ENABLED ? [{ key: 'audit', label: 'Audit log', path: '/audit', group: 'System', icon: ICONS.audit }] : []),
  ],
  nbte_desk_officer: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'institutions', label: 'Institutions', path: '/institutions', group: 'Workspace', icon: ICONS.institutions },
    { key: 'projects', label: 'Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'assignments', label: 'Assignments', path: '/assignments', group: 'Workspace', icon: ICONS.assignments },
    { key: 'reviews', label: 'Reviews', path: '/reviews', group: 'Workspace', icon: ICONS.reviews },
    { key: 'enquiries', label: 'Enquiries', path: '/enquiries', group: 'Workspace', icon: ICONS.enquiries },
  ],
  ir_officer: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'projects', label: 'Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'enquiries', label: 'Enquiries', path: '/enquiries', group: 'Workspace', icon: ICONS.enquiries },
    { key: 'industry-partners', label: 'Industry Partners', path: '/industry-partners', group: 'Workspace', icon: ICONS.industryPartners },
  ],
  review_committee: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'projects', label: 'Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'reviews', label: 'Reviews', path: '/reviews', group: 'Workspace', icon: ICONS.reviews },
  ],
  ict_publisher: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'projects', label: 'Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'publications', label: 'Public showcase', path: '/publications', group: 'Workspace', icon: ICONS.publications },
  ],
  institution_desk_officer: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'projects', label: 'My Projects', path: '/projects', group: 'Workspace', icon: ICONS.projects },
    { key: 'submit', label: 'Submit Project', path: '/projects/submit', group: 'Workspace', icon: ICONS.submit },
    { key: 'enquiries', label: 'Enquiries', path: '/enquiries', group: 'Workspace', icon: ICONS.enquiries },
  ],
  industry_partner: [
    { key: 'dashboard', label: 'Home', path: '/dashboard', group: 'Start here', icon: ICONS.home },
    { key: 'enquiries', label: 'My enquiries', path: '/enquiries', group: 'Workspace', icon: ICONS.enquiries },
    { key: 'publications', label: 'Public showcase', path: '/publications', group: 'Workspace', icon: ICONS.publications },
  ],
};

const ICON_TONES: Record<string, string> = {
  dashboard: 'green',
  users: 'violet',
  institutions: 'sky',
  projects: 'blue',
  reviews: 'amber',
  assignments: 'amber',
  enquiries: 'rose',
  settings: 'slate',
  publications: 'teal',
  submit: 'mint',
  permissions: 'indigo',
  categories: 'lime',
  rules: 'orange',
  'request-types': 'mint',
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const user = useAuthUser();
  const items = user ? NAV_ITEMS[user.role] || [] : [];

  const groups = items.reduce((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {} as Record<string, NavItem[]>);

  return (
    <aside
      className={`pp-side ${isOpen ? 'is-open' : ''}`}
      id="pp-side"
      aria-label="Portal navigation"
    >
      <div className="pp-side__top">
        <a href="/" className="pp-side__brand" onClick={onClose}>
          <span className="pp-side__crest">
            <img src="/img/brand/nbte-logo-mono-white.svg" alt="" width="30" height="32" />
          </span>
          <span>
            <strong>NBTE TVET Innovation</strong>
            <small>Research &amp; Innovation</small>
          </span>
        </a>
        <button type="button" className="pp-side__close" onClick={onClose} aria-label="Close menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <nav className="pp-nav" aria-label="Portal sections" data-tour="sidebar-nav">
        {Object.entries(groups).map(([groupName, groupItems]) => {
          return (
            <div key={groupName}>
              <p className="pp-nav__group">{groupName}</p>
              {groupItems.map((item) => (
                <NavLink
                  key={item.key}
                  to={item.path}
                  className={({ isActive }) =>
                    `pp-nav__link ${isActive ? 'is-active' : ''}`
                  }
                  onClick={onClose}
                >
                  {({ isActive }) => (
                  <>
                  {isActive && <motion.span layoutId="pp-nav-pill" className="pp-nav__pill" transition={spring.snappy} aria-hidden="true" />}
                  <span className={`pp-nav__ic pp-nav__ic--${ICON_TONES[item.key] ?? 'green'}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={item.icon} />
                    </svg>
                  </span>
                  <span className="pp-nav__label">{item.label}</span>
                  </>
                  )}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      <div className="pp-help">
        <span className="pp-help__ic" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
        <div>
          <strong>Need help?</strong>
          <button
            type="button"
            className="pp-help__link"
            onClick={() => {
              openGuide();
              onClose();
            }}
          >
            Open Guide me
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
