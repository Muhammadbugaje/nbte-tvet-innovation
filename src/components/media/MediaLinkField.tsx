// ============================================================================
// Paste-a-link field for photos and documents the institution hosts itself
// (Google Drive, Cloudinary, OneDrive, Dropbox, its own website). Mirrors the
// server's checks (core/links.py) so mistakes show before submitting; the
// server re-checks everything.
// ============================================================================

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../ui/Button';
import { Icon } from '../ui/icons';

export type LinkKind = 'image' | 'document';

const PROVIDERS: Array<[RegExp, string]> = [
  [/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/, 'Google Drive'],
  [/(^|\.)cloudinary\.com$/, 'Cloudinary'],
  [/(^|\.)onedrive\.live\.com$|(^|\.)1drv\.ms$|sharepoint\.com$/, 'OneDrive'],
  [/(^|\.)dropbox\.com$|(^|\.)dropboxusercontent\.com$/, 'Dropbox'],
];

export function providerOf(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return PROVIDERS.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, '');
  } catch {
    return 'Link';
  }
}

/** Returns [normalisedUrl, error]. */
export function checkMediaLink(raw: string, kind: LinkKind): [string, string] {
  const url = raw.trim();
  if (!url) return ['', 'Paste a link to the file.'];
  if (url.length > 500) return ['', 'The link is longer than 500 characters.'];
  let u: URL;
  try { u = new URL(url); } catch { return ['', 'That does not look like a web link.']; }
  if (u.protocol !== 'https:') return ['', 'Use a secure link that starts with https://.'];
  if (u.username || u.password) return ['', 'Links must not contain a user name or password.'];
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.local')) return ['', 'Use a public link.'];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return ['', 'Use a web address, not an IP address.'];
  if (/[<>"'`\s]/.test(url)) return ['', 'The link contains characters that are not allowed.'];
  if (kind === 'image' && host === 'drive.google.com') {
    const m = /^\/file\/d\/([A-Za-z0-9_-]{5,})/.exec(u.pathname);
    if (m) return [`https://drive.google.com/thumbnail?id=${m[1]}&sz=w1600`, ''];
  }
  return [url, ''];
}

interface Props {
  kind: LinkKind;
  onAdd: (url: string, name: string) => void;
  disabled?: boolean;
  withName?: boolean;
  placeholder?: string;
}

export function MediaLinkField({ kind, onAdd, disabled, withName, placeholder }: Props) {
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const add = () => {
    const [clean, err] = checkMediaLink(url, kind);
    if (err) { setError(err); return; }
    onAdd(clean, name.trim() || (kind === 'image' ? `Photo on ${providerOf(clean)}` : `Document on ${providerOf(clean)}`));
    setUrl(''); setName(''); setError('');
  };

  return (
    <div className="media-link">
      <div className="media-link__row">
        <span className="media-link__icon" aria-hidden="true"><Icon name="link" size={16} /></span>
        <input
          className={`input ${error ? 'is-invalid' : ''}`}
          type="url"
          inputMode="url"
          value={url}
          disabled={disabled}
          onChange={(e) => { setUrl(e.target.value); if (error) setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={placeholder ?? 'https://drive.google.com/file/d/… or https://res.cloudinary.com/…'}
          aria-label={kind === 'image' ? 'Link to the photograph' : 'Link to the document'}
          spellCheck={false}
        />
        {withName && (
          <input className="input media-link__name" value={name} disabled={disabled} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" aria-label="Document name" />
        )}
        <Button type="button" variant="primary" onClick={add} disabled={disabled || !url.trim()}>Add link</Button>
      </div>
      <AnimatePresence>
        {error && <motion.span className="field-error" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{error}</motion.span>}
      </AnimatePresence>
      <p className="field-hint">
        Host the file yourself and make it viewable by anyone with the link — NBTE keeps only the link, never the file.
        {kind === 'image' && ' Google Drive share links are turned into a direct image link for you.'}
      </p>
    </div>
  );
}
