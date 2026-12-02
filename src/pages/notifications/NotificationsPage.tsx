// ============================================================================
// NBTE TVET Innovation — Notifications Page
// Full-screen notifications view with read/unread states, filters, and read-all.
// ============================================================================

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { usePortalData, markNotificationRead, markAllNotificationsRead, unreadCount } from '../../store/portalStore';
import { useAuthUser } from '../../store/authStore';

const TONE_LABEL: Record<string, string> = {
  success: 'Success',
  warning: 'Warning',
  danger: 'Alert',
  info: 'Info',
  primary: 'Update',
};

export default function NotificationsPage() {
  const user = useAuthUser();
  const navigate = useNavigate();
  const data = usePortalData();
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [tab, setTab] = useState<'all' | 'success' | 'warning' | 'danger' | 'info' | 'primary'>('all');

  const all = useMemo(() => {
    if (!user) return [];
    return data.notifications
      .filter((n) => n.audience === 'all' || n.audience === user.role)
      .map((n) => ({ ...n, read: Boolean(n.read_by.includes(user.id)) }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [data.notifications, user]);

  const filtered = useMemo(() => {
    return all.filter((n) => {
      const byRead = filter === 'all' || (filter === 'unread' && !n.read) || (filter === 'read' && n.read);
      const byTab = tab === 'all' || n.tone === tab;
      return byRead && byTab;
    });
  }, [all, filter, tab]);

  const open = (id: string, link?: string) => {
    markNotificationRead(id, user?.id ?? '');
    if (link) navigate(link, { replace: true });
  };

  return (
    <div className="notifications-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Notifications</h1>
          <p>{unreadCount(user?.role ?? 'superadmin', user?.id)} unread · {all.length} total</p>
        </div>
        <div className="page-header__actions">
          <Button variant="ghost" size="sm" onClick={() => markAllNotificationsRead(user?.role ?? 'superadmin', user?.id ?? '')} disabled={all.every((n) => n.read)}>
            Mark all read
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate('/dashboard')}>Back to home</Button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="filter-group">
          <label className="filter-label">Status</label>
          <select id="notif-filter" className="input filter-select" value={filter} onChange={(e) => setFilter(e.target.value as any)}>
            <option value="all">All notifications</option>
            <option value="unread">Unread only</option>
            <option value="read">Read only</option>
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label">Type</label>
          <select id="notif-tab" className="input filter-select" value={tab} onChange={(e) => setTab(e.target.value as any)}>
            <option value="all">All types</option>
            <option value="success">Success</option>
            <option value="warning">Warning</option>
            <option value="danger">Alert</option>
            <option value="info">Info</option>
            <option value="primary">Update</option>
          </select>
        </div>
        <Input id="notif-search" label="Search" placeholder="Search notifications…" value="" onChange={() => {}} />
      </div>

      <Card>
        <div className="card-body">
          {filtered.length === 0 ? (
            <div className="empty-state" style={{ padding: 'var(--space-8)' }}>
              <p>No notifications match your filters.</p>
              <Button variant="ghost" size="sm" onClick={() => { setFilter('all'); setTab('all'); }}>
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="notification-list">
              {filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`notification-item ${n.read ? '' : 'is-unread'} tone-${n.tone}`}
                  onClick={() => open(n.id, n.link)}
                >
                  <span className="notification-item__dot" aria-hidden="true" />
                  <div className="notification-item__body">
                    <div className="notification-item__head">
                      <strong>{n.title}</strong>
                      <Badge variant={n.tone as any}>{TONE_LABEL[n.tone]}</Badge>
                    </div>
                    <div className="notification-item__text">{n.body}</div>
                    <small className="notification-item__time">
                      {new Date(n.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </small>
                  </div>
                  {!n.read && <span className="notification-item__badge">New</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
