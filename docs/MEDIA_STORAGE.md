# Media storage — where files live, and how to move them later

**Today:** every file is on the local disk of the API server. Nothing is in
the cloud yet. That was the owner's call ("leave it in drive for now"): when
we deploy we choose between our own server, Cloudinary and Supabase Storage,
and only the storage setting changes — no model, view or URL changes.

## The two stores

| Store | Setting | Default path (dev) | Reachable by URL? |
|---|---|---|---|
| **Public** (`default`) | `MEDIA_ROOT` | `backend/media/` | Yes, `/media/...` |
| **Restricted** (`restricted`) | `PROTECTED_MEDIA_ROOT` | `backend/protected_media/` | **Never.** Only through a signed link that expires in 10 minutes (`/api/v1/files/<token>/`), issued after a permission check |

Both folders are git-ignored.

## Folder map

| Folder | Store | What | Who can open it |
|---|---|---|---|
| `projects/photos/` | public | Cleared project photographs (re-encoded, EXIF/GPS stripped, max 2400 px) | Anyone once published; the record is still scoped |
| `users/avatars/` | public | Profile pictures | Signed-in users |
| `branding/` | public | Portal branding uploads | Anyone |
| `projects/documents/` | restricted | Supporting documents (PDF/Word/Excel) | NBTE staff and the owning institution |
| `enquiries/attachments/` | restricted | Files attached to enquiries | IR/desk staff and the institution it was routed to |
| `documents/issued/` | restricted | Generated PDFs: dossiers, publication certificates, referral letters | Whoever can see the subject record. Anyone can **verify** one at `/verify` (public facts only) |
| `datahub/imports/` | restricted | Uploaded workbooks awaiting confirmation (single-use token) | Superadmin |
| `datahub/exports/` | restricted | A copy of every export, for the record | Superadmin |

Every file is saved as `<folder>/<random uuid>.<ext>`, so names never leak
and never collide. The original filename is stored on the database row and
used again for downloads.

Uploads are checked before saving: extension allow-list (pdf, doc, docx, xls,
xlsx, jpg, jpeg, png, webp), 10 MB limit, and the file's real content must
match its extension (magic bytes / image decode).

## Phases

### Phase A — now: local disk (done)
Development uses `backend/media` and `backend/protected_media`.

### Phase B — first deploy on Render: persistent disk
`render.yaml` mounts a 5 GB disk at `/var/data` and sets
`MEDIA_ROOT=/var/data/media`, `PROTECTED_MEDIA_ROOT=/var/data/protected`.
Trade-offs: needs a paid instance; one instance only (a disk attaches to one
service); back it up (Render snapshots the disk daily).

### Phase C — choose the long-term home
Pick per store; the two do not have to match.

| Option | Good for | Change |
|---|---|---|
| **Our own server** (NBTE data centre / VPS) | Data stays in Nigeria, no vendor | Keep `FileSystemStorage`; point the two paths at the server disk; let nginx serve `/media/` |
| **Cloudinary** | Public photos (automatic resizing, CDN) | `pip install django-cloudinary-storage`; set `STORAGES["default"]` to its media storage; keep `restricted` on disk or private storage |
| **Supabase Storage** | Everything; same vendor as the database | Two buckets: `public-media` (public) and `restricted-media` (private). Use the S3-compatible endpoint with `django-storages[s3]`: `STORAGES["default"]` → public bucket, `STORAGES["restricted"]` → private bucket with `querystring_auth=True`, so signed URLs replace our signed-link view |

The rule for any option: **the restricted store must not be public.** Either
keep our signed-link view in front of it, or use a private bucket with
short-lived signed URLs.

### Phase D — migrate existing files
1. Put the site in maintenance mode (or pause uploads).
2. Copy each folder to the new store with the same relative paths
   (`rclone copy /var/data/media remote:public-media`, and likewise for the
   restricted folder). Database rows store relative names, so nothing in the
   database changes.
3. Switch `STORAGES`, deploy, and open a photo and a signed document link to check.
4. Keep the old disk for a week, then remove it.
