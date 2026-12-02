// ============================================================================
// NBTE TVET Innovation — Guide me events
// Lets any page or button open the guide picker or a specific walkthrough.
// ============================================================================

export interface OpenGuideDetail {
  tourId?: string;
}

export const GUIDE_EVENT = 'nbte:open-guide';

export function openGuide(tourId?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<OpenGuideDetail>(GUIDE_EVENT, { detail: { tourId } }),
  );
}
