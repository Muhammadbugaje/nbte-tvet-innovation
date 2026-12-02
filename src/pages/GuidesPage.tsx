// ============================================================================
// NBTE TVET Innovation — Guides Page
// Documentation and how-to guides for the portal
// NBTE CSS classes: .page-header, .card, .card-body, .btn-group, .badge, .table,
// .table-wrap, .empty-state
// ============================================================================

import React from 'react';
import { NavLink } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

const GUIDES = [
  {
    title: 'How to Submit a Project',
    desc: 'Step-by-step guide for institutions completing the 39-question NBTE submission institution form, file uploads, and clearance workflow.',
    role: 'institution_desk_officer',
    to: '/projects/submit',
    icon: 'M12 4v16m8-8H4',
  },
  {
    title: 'Review & Clearance Process',
    desc: 'How the review committee assesses technical merit using the 10-point checklist and grants publication clearance.',
    role: 'review_committee',
    to: '/reviews',
    icon: 'M9 20v-6h6v6',
  },
  {
    title: 'Publication Gate',
    desc: 'Only four fields are ever published: institution name, project title, summary, and cleared photo + caption. Internal scores stay confidential.',
    role: 'ict_publisher',
    to: '/publications',
    icon: 'M14 2L6 9m12 0l-8 7-8-7',
  },
  {
    title: 'Industry Enquiries',
    desc: 'How industry partners connect with institutions through NBTE-routed enquiries, from submission to response.',
    role: 'ir_officer',
    to: '/enquiries',
    icon: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18',
  },
  {
    title: 'Institution Management',
    desc: 'Superadmin guide for registering institutions, managing status, and overseeing the national TVET network.',
    role: 'superadmin',
    to: '/institutions',
    icon: 'M5 9v11h14V9',
  },
  {
    title: 'User Management & Roles',
    desc: 'Managing portal users, role assignments, and access control across superadmin, desk officers, reviewers, and publishers.',
    role: 'superadmin',
    to: '/users',
    icon: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2',
  },
];

const ROLE_BADGE: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'> = {
  superadmin: 'danger',
  nbte_desk_officer: 'info',
  ir_officer: 'warning',
  review_committee: 'success',
  ict_publisher: 'primary',
  institution_desk_officer: 'neutral',
};

export default function GuidesPage() {
  return (
    <div className="guides-page">
      <div className="page-header">
        <h1>Guides & Resources</h1>
        <p>Everything you need to navigate the NBTE TVET Innovation Portal</p>
      </div>

      <div className="showcase-grid">
        {GUIDES.map((g) => (
          <Card key={g.title} className="hover lift">
            <div className="card-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
                <div className="pp-nav__ic" style={{ width: 32, height: 32 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={g.icon} />
                  </svg>
                </div>
                <Badge variant={ROLE_BADGE[g.role]}>{g.role.replace(/_/g, ' ')}</Badge>
              </div>
              <h3>{g.title}</h3>
              <p>{g.desc}</p>
              <div className="btn-group" style={{ marginTop: 'auto' }}>
                <NavLink to={g.to} className="btn btn-ghost btn-sm">
                  Open {g.title.split(' ').slice(-1)[0]} →
                </NavLink>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="card-body">
          <h3>About the Portal</h3>
          <p>
            The NBTE TVET Innovation Portal is Nigeria’s national platform for technical and
            vocational education research. Institutions submit projects through a 39-question
            assessment instrument, the review committee assesses technical merit, and cleared
            projects are published to the public showcase.
          </p>
          <p>
            Only four fields are ever made public: the institution name, project title,
            summary, and cleared photo with caption. Internal reviewer scores and notes remain
            confidential throughout the process.
          </p>
          <div className="btn-group">
            <Button variant="primary">Contact NBTE Support</Button>
            <Button variant="ghost">View Documentation</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
