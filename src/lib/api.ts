import { getIdTokenOrNull } from './firebase.ts';

/**
 * The storefront and its API can live on different hosts (for example a static
 * Vercel site talking to an Express server on Render). Set VITE_API_BASE_URL at
 * build time to point every request at that server; leave it empty to keep the
 * same-origin /api/* behaviour.
 */
const RAW_API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').trim();
export const API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (!API_BASE) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Thrown when the request never reached a working API (wrong host, 404, HTML). */
export class ApiUnavailableError extends Error {
  constructor(
    message = 'We could not reach the store server just now. Please try again in a moment.'
  ) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

export function isBackendUnavailable(error: unknown): boolean {
  return error instanceof ApiUnavailableError;
}

/** Keeps server/proxy noise out of customer-facing messages. */
export function cleanErrorMessage(raw: string, fallback: string): string {
  const text = String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.length < 3) return fallback;
  if (/^<!?doctype|^the page could not be found|^not_found|^cannot get |^404|^internal server error/i.test(text)) {
    return fallback;
  }
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  requireToken = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const token = await getIdTokenOrNull();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (requireToken) {
    throw new Error('Please sign in to continue.');
  }

  let resp: Response;
  try {
    resp = await fetch(apiUrl(url), {
      cache: 'no-store',
      ...options,
      headers,
    });
  } catch {
    throw new ApiUnavailableError();
  }

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const text = await resp.text();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    text.trimStart().startsWith('<!doctype') ||
    text.trimStart().startsWith('<html');

  if (looksLikeHtml) {
    // A static host answered with its SPA shell: there is no API behind this URL.
    throw new ApiUnavailableError();
  }

  let data: unknown = null;
  let parsed = true;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    parsed = false;
    data = { error: text || 'Unexpected server response' };
  }

  if (!resp.ok) {
    // 404/5xx with a body that is not our JSON error shape means the API is not there.
    if (!parsed && (resp.status === 404 || resp.status >= 500)) {
      throw new ApiUnavailableError();
    }
    const rawMsg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : '';
    throw new Error(cleanErrorMessage(rawMsg, `Request failed (${resp.status})`));
  }

  if (!parsed) {
    throw new ApiUnavailableError();
  }

  return data as T;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export async function apiUploadWithProgress<T>(
  url: string,
  formData: FormData,
  method: 'POST' | 'PUT' = 'POST',
  onProgress?: (progress: UploadProgress) => void,
  requireToken = false,
  timeoutMs = 5 * 60 * 1000
): Promise<T> {
  const token = await getIdTokenOrNull();
  if (!token && requireToken) {
    throw new Error('Please sign in to continue.');
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, apiUrl(url), true);
    xhr.timeout = timeoutMs;
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.setRequestHeader('Cache-Control', 'no-store');

    xhr.upload.onprogress = (evt) => {
      if (!onProgress) return;
      if (evt.lengthComputable && evt.total > 0) {
        const percent = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onProgress({ loaded: evt.loaded, total: evt.total, percent });
      }
    };

    xhr.onload = () => {
      const text = xhr.responseText || '';
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { error: text || 'Unexpected server response' };
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
        return;
      }

      if (xhr.status === 413) {
        reject(new Error('File is too large for a single request. Please try uploading again.'));
        return;
      }

      const rawMsg =
        data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : '';
      reject(new Error(cleanErrorMessage(rawMsg, `Upload failed (${xhr.status})`)));
    };

    xhr.onerror = () => {
      reject(new ApiUnavailableError('Upload could not reach the store server. Check your connection and try again.'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Upload timed out. Please check your internet speed and try again.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.send(formData);
  });
}
