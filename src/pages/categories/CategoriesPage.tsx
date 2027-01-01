// ============================================================================
// NBTE TVET Innovation — Project Categories
// Taxonomy used by submissions, filters and the public showcase.
// ============================================================================

import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import {
  addCategory,
  categoryUsage,
  deleteCategory,
  toggleCategory,
  updateCategory,
  usePortalData,
} from '../../store/portalStore';
import type { CategoryRecord } from '../../store/portalStore';
import { toast } from '../../store/toastStore';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const TONES = ['green', 'mint', 'teal', 'sky', 'blue', 'violet', 'indigo', 'amber', 'orange', 'rose', 'slate'];

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  tone: 'green',
  active: true,
};

type FormState = typeof EMPTY_FORM;

export default function CategoriesPage() {
  const data = usePortalData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.categories.filter((c) => {
      const matchFilter =
        filter === 'all' || (filter === 'active' ? c.active : !c.active);
      const matchQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [data.categories, query, filter]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  };

  const openEdit = (record: CategoryRecord) => {
    setEditing(record);
    setForm({
      code: record.code,
      name: record.name,
      description: record.description,
      tone: record.tone,
      active: record.active,
    });
    setError('');
    setOpen(true);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setError('Code and name are required.');
      return;
    }
    try {
      if (editing) {
        updateCategory(editing.id, form);
        toast.success('Category updated', form.name);
      } else {
        addCategory(form);
        toast.success('Category created', form.name);
      }
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category.');
    }
  };

  const remove = async (record: CategoryRecord) => {
    const used = categoryUsage(record.name);
    if (used > 0) {
      toast.error('Category is in use', `${used} project${used === 1 ? '' : 's'} still use ${record.name}. Reassign them first.`);
      return;
    }
    if (!(await confirmDialog({ title: `Delete the category “${record.name}”?`, tone: 'danger', confirmLabel: 'Delete category' }))) return;
    deleteCategory(record.id);
    toast.warning('Category deleted', record.name);
  };

  const activeCount = data.categories.filter((c) => c.active).length;
  const usedCount = data.categories.filter((c) => categoryUsage(c.name) > 0).length;

  return (
    <div className="management-page categories-page">
      <div className="page-header page-header--row">
        <div>
          <h1>Categories</h1>
          <p>The taxonomy that powers submission dropdowns, filters and the public showcase.</p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" data-tour="cat-new" onClick={openAdd}>New category</Button>
        </div>
      </div>

      <div className="summary-strip" data-tour="cat-summary">
        <div className="summary-strip__item">
          <span>Categories</span>
          <strong>{data.categories.length}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Active</span>
          <strong>{activeCount}</strong>
        </div>
        <div className="summary-strip__item">
          <span>In use</span>
          <strong>{usedCount}</strong>
        </div>
        <div className="summary-strip__item">
          <span>Unassigned</span>
          <strong>{data.categories.length - usedCount}</strong>
        </div>
      </div>

      <div className="management-toolbar">
        <Input
          label="Search"
          id="category-search"
          placeholder="Search categories…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="segmented segmented--inline" role="tablist" aria-label="Category status">
          {(['all', 'active', 'inactive'] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={filter === f ? 'is-active' : ''}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="category-grid" data-tour="cat-grid">
        {filtered.map((record) => {
          const used = categoryUsage(record.name);
          return (
            <Card key={record.id} className={`category-card ${record.active ? '' : 'is-inactive'}`}>
              <div className={`category-card__tile category-card__tile--${record.tone}`}>
                <span>{record.code}</span>
              </div>
              <div className="category-card__body">
                <div className="category-card__head">
                  <h3>{record.name}</h3>
                  <Badge variant={record.active ? 'success' : 'neutral'}>
                    {record.active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <p>{record.description}</p>
                <div className="category-card__meta">
                  <span><strong>{used}</strong> project{used === 1 ? '' : 's'}</span>
                  <span className="mono-code">{record.code}</span>
                </div>
                <div className="category-card__actions">
                  <Button variant="subtle" size="sm" onClick={() => openEdit(record)}>Edit</Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => {
                      toggleCategory(record.id);
                      toast.info('Category status changed', `${record.name} is now ${record.active ? 'inactive' : 'active'}.`);
                    }}
                  >
                    {record.active ? 'Disable' : 'Enable'}
                  </Button>
                  <Button variant="subtle" size="sm" className="text-danger" onClick={() => remove(record)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <Card>
          <div className="empty-state">
            <p>No categories match your filters.</p>
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setFilter('all'); }}>Clear filters</Button>
          </div>
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit category' : 'New category'}
        description="Categories appear in the submission wizard and the public showcase filters."
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="category-form">
              {editing ? 'Save changes' : 'Create category'}
            </Button>
          </>
        }
      >
        <form id="category-form" className="form-grid" onSubmit={save} noValidate>
          {error && <div className="alert alert-danger" role="alert" style={{ gridColumn: '1 / -1' }}>{error}</div>}
          <Input label="Code" id="cat-code" value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="e.g. ENG" maxLength={8} required />
          <Input label="Name" id="cat-name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Engineering" required />
          <div className="field field--full">
            <label className="field-label" htmlFor="cat-description">Description</label>
            <textarea id="cat-description" className="input" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What kinds of innovation belong here?" />
          </div>
          <div className="field field--full">
            <span className="field-label">Tile colour</span>
            <div className="tone-picker">
              {TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  className={`tone-picker__swatch category-card__tile--${tone} ${form.tone === tone ? 'is-active' : ''}`}
                  onClick={() => set('tone', tone)}
                  aria-label={tone}
                  aria-pressed={form.tone === tone}
                />
              ))}
            </div>
          </div>
          <div className="field field--full">
            <label className="check-row">
              <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />
              <span>Active — show in submission and filter menus</span>
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
