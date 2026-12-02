// ============================================================================
// Browser file helpers — image compression and size formatting.
// Uploaded images are downscaled before being stored locally so a normal
// 5 MB photograph does not exhaust browser storage.
// ============================================================================

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_DOC_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS = 3;

export const ACCEPTED_PHOTO = ['image/jpeg', 'image/png'];
export const ACCEPTED_DOCS = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validatePhoto(file: File): string | null {
  if (!ACCEPTED_PHOTO.includes(file.type)) return 'The photograph must be a JPG or PNG file.';
  if (file.size > MAX_PHOTO_BYTES) return 'The photograph must be 5 MB or smaller.';
  return null;
}

export function validateDocument(file: File): string | null {
  if (!ACCEPTED_DOCS.includes(file.type)) return 'Supporting documents must be PDF, Word or DOCX files.';
  if (file.size > MAX_DOC_BYTES) return 'Each supporting document must be 5 MB or smaller.';
  return null;
}

/** Read a JPG/PNG, downscale it to at most 1200px and return a data URL. */
export function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The photograph could not be read.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('The photograph could not be read.'));
      image.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('The photograph could not be processed.'));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
