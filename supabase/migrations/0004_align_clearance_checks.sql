-- ============================================================================
-- NBTE TVET Innovation Portal — Migration 4
-- Align clearance and decision CHECK constraints with the app's domain types.
--
-- The initial schema (0001) used an earlier vocabulary
-- ('cleared' / 'returned' / 'return') that the portal never produces. The
-- real types in src/rules/publication.ts and src/rules/review.ts are:
--   SummaryClearance = 'yes' | 'no' | 'pending'
--   PhotoClearance   = 'yes' | 'no' | 'pending' | 'no_photo'
--   Decision         = 'approved' | 'hold' | 'reject'
-- ============================================================================

alter table public.projects drop constraint if exists projects_summary_clearance_check;
alter table public.projects add constraint projects_summary_clearance_check
  check (summary_clearance in ('yes', 'no', 'pending'));

alter table public.projects drop constraint if exists projects_photo_clearance_check;
alter table public.projects add constraint projects_photo_clearance_check
  check (photo_clearance in ('yes', 'no', 'pending', 'no_photo'));

alter table public.reviews drop constraint if exists reviews_decision_check;
alter table public.reviews add constraint reviews_decision_check
  check (decision in ('approved', 'hold', 'reject'));
