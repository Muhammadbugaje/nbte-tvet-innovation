// ============================================================================
// NBTE TVET Innovation — centred crest watermark (mirrors the NBTE ICT hero)
// Faint, theme-aware, with the gear ring turning at a glacial 140s per turn.
// ============================================================================

import { useId } from 'react';
import { NBTE_CREST_SVG } from './nbteCrest';

interface CrestWatermarkProps {
  /** Extra class for placement contexts (e.g. dashboard page-hero). */
  className?: string;
}

export function CrestWatermark({ className }: CrestWatermarkProps) {
  // The inlined SVG carries a mask id — make it unique per instance so the
  // component can safely render more than once on a page.
  const uid = useId().replace(/:/g, '');
  const html = NBTE_CREST_SVG.split('nbteMonoCut').join(`nbteMonoCut-${uid}`);

  return (
    <span
      className={`landing-crest ${className ?? ''}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default CrestWatermark;
