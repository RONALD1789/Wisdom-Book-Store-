import { getIdTokenOrNull } from './firebase.ts';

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

  const resp = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const text = await resp.text();
  if (contentType.includes('text/html') || text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html')) {
    throw new Error('Backend API is unavailable on this deployment.');
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!resp.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${resp.status})`;
    throw new Error(errMsg);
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
    xhr.open(method, url, true);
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

      const errMsg =
        data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : `Upload failed (${xhr.status})`;
      reject(new Error(errMsg));
    };

    xhr.onerror = () => {
      reject(new Error('Network error during upload. Please check your connection and try again.'));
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
