// ============================================================================
// NBTE TVET Innovation — Publication Gate
//
// A project may only be published when the summary and photo have both been
// cleared AND the project has left draft/submitted review limbo.
// Only four fields are publishable: institution name, title, summary, photo.
// ============================================================================

export interface PublishableProject {
  status?: string;
  summary_clearance?: string;
  photo_clearance?: string;
  title?: string;
  summary?: string;
  photo_url?: string;
}

/** True when every publication prerequisite is satisfied. */
export function canPublish(project: PublishableProject): boolean {
  return getPublicationBlockers(project).length === 0;
}

/** Human-readable reasons the project is not yet publishable. */
export function getPublicationBlockers(project: PublishableProject): string[] {
  const blockers: string[] = [];

  if (!project.title || !project.title.trim()) {
    blockers.push('A project title is required.');
  }

  if (!project.summary || !project.summary.trim()) {
    blockers.push('A cleared summary is required.');
  }

  if (!project.photo_url) {
    blockers.push('A cleared project photo is required.');
  }

  if (project.summary_clearance !== 'cleared') {
    blockers.push('Summary clearance has not been granted.');
  }

  if (project.photo_clearance !== 'cleared') {
    blockers.push('Photo clearance has not been granted.');
  }

  const publishableStatuses = ['submitted', 'approved', 'cleared'];
  if (project.status && !publishableStatuses.includes(project.status)) {
    blockers.push(`Project status "${project.status}" is not eligible for publication.`);
  }

  return blockers;
}
