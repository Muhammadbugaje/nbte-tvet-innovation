-- ============================================================================
-- NBTE TVET Innovation Portal — Migration 3
-- Relax project_ref uniqueness.
--
-- The portal keeps project_ref empty ('') until a draft is submitted, so two
-- drafts legitimately share the empty value. Business references stay unique
-- once assigned (the app derives them from institution + year + serial); this
-- index keeps lookups fast without rejecting concurrent drafts.
-- ============================================================================

alter table public.projects drop constraint if exists projects_project_ref_key;

create index if not exists idx_projects_project_ref on public.projects(project_ref);
