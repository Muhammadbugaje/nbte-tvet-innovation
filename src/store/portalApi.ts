// ============================================================================
// Store → API routes (VITE_DATA_BACKEND=api).
//
// Each store action first runs locally (instant, optimistic UI — the same
// validation the MVP had), then the matching server action below is queued.
// The server is authoritative: after every call the store re-hydrates from
// /api/v1/bootstrap/, so refs, versions, notifications and any refusal
// (shown as a toast) replace the optimistic guess.
//
// Files: a data: URL photo is uploaded as a real file to
// /projects/<id>/photo/; supporting documents staged by the submit wizard
// (stageProjectDocuments) go to /projects/<id>/documents/.
// ============================================================================

import { api, upload } from '../data/apiClient';
import { enqueue, mutate } from '../data/apiSync';
import { getSession } from '../data/apiClient';

type Route = (result: any, ...args: any[]) => void;

const V1 = '/api/v1';
let stagedDocuments: File[] = [];
let stagedLinks: Array<{ url: string; name: string }> = [];

/** Links-only mode: documents the institution hosts itself, sent after the record exists. */
export function stageProjectDocumentLinks(links: Array<{ url: string; name: string }>) {
  stagedLinks = links;
}

/** The submit wizard hands over the real File objects before addProject runs. */
export function stageProjectDocuments(files: File[]) {
  stagedDocuments = files;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(b64 ?? '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

const isData = (v: unknown): v is string => typeof v === 'string' && v.startsWith('data:');

function uploadPhoto(projectId: string, dataUrl: string, name = 'photo.jpg', caption?: string) {
  return enqueue(() => {
    const form = new FormData();
    const blob = dataUrlToBlob(dataUrl);
    form.append('file', blob, name.replace(/\.[^.]+$/, '') + (blob.type === 'image/png' ? '.png' : '.jpg'));
    if (caption) form.append('caption', caption);
    return upload(`${V1}/projects/${projectId}/photo/`, form);
  });
}

function uploadDocuments(projectId: string, files: File[]) {
  return Promise.all(
    files.map((file) =>
      enqueue(() => {
        const form = new FormData();
        form.append('file', file, file.name);
        return upload(`${V1}/projects/${projectId}/documents/`, form);
      }),
    ),
  );
}

/** Strip a data: URL photo (sent as a file instead) and client-only fields. */
function projectPatch(patch: Record<string, unknown>) {
  const { photo_url, documents, updated_at, ...rest } = patch;
  void documents;
  void updated_at;
  return isData(photo_url) ? rest : { ...rest, ...(photo_url !== undefined ? { photo_url } : {}) };
}

const fire = (p: Promise<unknown>) => void p.catch(() => undefined);

export const API_ROUTES: Record<string, Route> = {
  // --- Institutions ---------------------------------------------------------
  addInstitution: (r) => fire(mutate('POST', `${V1}/institutions/`, r)),
  updateInstitution: (_r, id, patch) => fire(mutate('PATCH', `${V1}/institutions/${id}/`, patch)),
  deleteInstitution: (_r, id) => fire(mutate('DELETE', `${V1}/institutions/${id}/`)),

  // --- Projects -------------------------------------------------------------
  addProject: (r, input) => {
    const docs = stagedDocuments;
    const links = stagedLinks;
    stagedDocuments = [];
    stagedLinks = [];
    const photo = isData(input.photo_url) ? (input.photo_url as string) : '';
    const withFiles = Boolean(photo || docs.length || links.length);
    const body = { ...projectPatch(input), id: r.id, submit: Boolean(input.submit) && !withFiles };
    fire(
      (async () => {
        await mutate('POST', `${V1}/projects/`, body);
        if (photo) await uploadPhoto(r.id, photo, input.answers?.q29 || 'photo.jpg', input.photo_caption);
        if (docs.length) await uploadDocuments(r.id, docs);
        for (const l of links) await enqueue(() => api.post(`${V1}/projects/${r.id}/documents/`, l));
        if (input.submit && withFiles) await mutate('POST', `${V1}/projects/${r.id}/submit/`);
      })(),
    );
  },
  updateProject: (_r, id, patch) => fire(mutate('PATCH', `${V1}/projects/${id}/`, projectPatch(patch))),
  updateProjectContent: (_r, id, patch) => {
    fire(
      (async () => {
        await mutate('PATCH', `${V1}/projects/${id}/`, projectPatch(patch));
        if (isData(patch.photo_url)) await uploadPhoto(id, patch.photo_url, 'photo.jpg', patch.photo_caption);
      })(),
    );
  },
  submitProject: (_r, id) => fire(mutate('POST', `${V1}/projects/${id}/submit/`)),
  resubmitProject: (_r, id) => fire(mutate('POST', `${V1}/projects/${id}/resubmit/`)),
  withdrawProject: (_r, id, reason) => fire(mutate('POST', `${V1}/projects/${id}/withdraw/`, { reason })),
  assignReviewer: (_r, id, reviewer_id, due_at) =>
    fire(mutate('POST', `${V1}/projects/${id}/assign/`, { reviewer_id, due_at })),
  submitReview: (_r, input) => fire(mutate('POST', `${V1}/projects/${input.project_id}/review/`, input)),
  publishProject: (_r, id) => fire(mutate('POST', `${V1}/projects/${id}/publish/`)),
  requestClearanceUpdate: (_r, id, message) =>
    fire(mutate('POST', `${V1}/projects/${id}/request-clearance/`, { message })),
  unpublishProject: (_r, id, reason) => fire(mutate('POST', `${V1}/projects/${id}/unpublish/`, { reason })),
  updateClearances: (_r, id, patch) => {
    fire(
      (async () => {
        await mutate('POST', `${V1}/projects/${id}/clearances/`, projectPatch(patch));
        if (isData(patch.photo_url)) await uploadPhoto(id, patch.photo_url, 'photo.jpg', patch.photo_caption);
      })(),
    );
  },
  deleteProject: (_r, id) => fire(mutate('DELETE', `${V1}/projects/${id}/`)),

  // --- Enquiries ------------------------------------------------------------
  addEnquiry: (r, input) => {
    const body = { ...input, id: r.id, partnerName: input.partner_name, reasonOther: input.reason_other };
    fire(mutate('POST', getSession() ? `${V1}/enquiries/` : `${V1}/public/enquiries/`, body));
  },
  routeEnquiry: (_r, id, institution_id, response_due_at, notes = '') =>
    fire(mutate('POST', `${V1}/enquiries/${id}/route/`, { institution_id, response_due_at, notes })),
  holdEnquiry: (_r, id, notes) => fire(mutate('POST', `${V1}/enquiries/${id}/hold/`, { notes })),
  closeEnquiry: (_r, id, outcome, notes = '') =>
    fire(mutate('POST', `${V1}/enquiries/${id}/close/`, { outcome, notes })),
  respondToEnquiry: (_r, id, body) => fire(mutate('POST', `${V1}/enquiries/${id}/respond/`, { body })),
  setEnquiryStatus: (_r, id, status) => fire(mutate('POST', `${V1}/enquiries/${id}/status/`, { status })),
  updateEnquiryNotes: (_r, id, notes) => fire(mutate('POST', `${V1}/enquiries/${id}/notes/`, { notes })),

  // --- Notifications --------------------------------------------------------
  markNotificationRead: (_r, id) => fire(mutate('POST', `${V1}/notifications/${id}/read/`, {}, { quiet: true })),
  markAllNotificationsRead: () => fire(mutate('POST', `${V1}/notifications/read-all/`, {}, { quiet: true })),

  // --- Users ----------------------------------------------------------------
  addUser: (r, input) => fire(mutate('POST', `${V1}/users/`, { ...input, id: r.id })),
  updateUser: (_r, id, patch) => fire(mutate('PATCH', `${V1}/users/${id}/`, patch)),
  deleteUser: (_r, id) => fire(mutate('DELETE', `${V1}/users/${id}/`)),

  // --- Settings & permissions -----------------------------------------------
  updateSettings: (_r, patch) => fire(mutate('PATCH', `${V1}/settings/`, patch)),
  togglePermission: (matrix, role, module) =>
    fire(mutate('PUT', `${V1}/permissions/${role}/${module}/`, { actions: matrix?.[role]?.[module] ?? [] })),
  setRolePermissions: (_m, role, module, actions) =>
    fire(mutate('PUT', `${V1}/permissions/${role}/${module}/`, { actions })),
  resetPermissions: () => fire(mutate('POST', `${V1}/permissions/reset/`)),

  // --- Registries -----------------------------------------------------------
  addRequestType: (r) => fire(mutate('POST', `${V1}/request-types/`, r)),
  updateRequestType: (_r, id, patch) => fire(mutate('PATCH', `${V1}/request-types/${id}/`, patch)),
  deleteRequestType: (_r, id) => fire(mutate('DELETE', `${V1}/request-types/${id}/`)),
  addCategory: (r) => fire(mutate('POST', `${V1}/categories/`, r)),
  updateCategory: (_r, id, patch) => fire(mutate('PATCH', `${V1}/categories/${id}/`, patch)),
  deleteCategory: (_r, id) => fire(mutate('DELETE', `${V1}/categories/${id}/`)),
  addRule: (r) => fire(mutate('POST', `${V1}/rules/`, r)),
  updateRule: (_r, id, patch) => fire(mutate('PATCH', `${V1}/rules/${id}/`, patch)),
  deleteRule: (_r, id) => fire(mutate('DELETE', `${V1}/rules/${id}/`)),
};
