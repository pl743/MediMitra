import axios from 'axios';

const isProductionBuild = import.meta.env?.PROD === true;
export const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL
  || (isProductionBuild ? '' : 'http://localhost:5000/api/v1');

if (isProductionBuild && !apiBaseUrl) {
  throw new Error('VITE_API_BASE_URL must point to the deployed Render API in production.');
}

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

let refreshRequest;

export async function withAuthRefresh(request) {
  try {
    return await request();
  } catch (error) {
    if (error.response?.status !== 401) throw error;

    if (!refreshRequest) {
      refreshRequest = api.post('/auth/refresh').finally(() => {
        refreshRequest = undefined;
      });
    }

    await refreshRequest;
    return request();
  }
}

export function getApiErrorMessage(error, fallback) {
  const status = error.response?.status;
  if (status >= 400 && status < 500 && typeof error.response.data?.message === 'string') {
    return error.response.data.message;
  }
  return fallback;
}

export async function extractApiErrorMessage(error, fallback) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        return parsed.message;
      }
    } catch {
      // Non-JSON blob error — fall through to status/fallback
    }
  }
  return getApiErrorMessage(error, fallback);
}

export async function fetchAuthorizedPdfPreview(url, options = {}) {
  const { params, signal } = options;
  const response = await withAuthRefresh(() => api.get(url, {
    params,
    responseType: 'blob',
    signal,
  }));
  const rawBlob = response.data;
  const responseContentType = response.headers?.['content-type']
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();
  const blobContentType = rawBlob instanceof Blob
    ? rawBlob.type.split(';', 1)[0].trim().toLowerCase()
    : '';

  if (rawBlob instanceof Blob && (responseContentType === 'application/json' || blobContentType === 'application/json')) {
    const text = await rawBlob.text();
    let message = 'The report could not be previewed.';
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.message === 'string') message = parsed.message;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }

  if ((responseContentType || blobContentType) !== 'application/pdf') {
    throw new Error('The server did not return a PDF report.');
  }

  const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });

  if (!pdfBlob.size) {
    throw new Error('The PDF report is empty.');
  }
  if (await pdfBlob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('The report file is not a valid PDF.');
  }

  return pdfBlob;
}

function filenameFromDisposition(value, fallbackFilename) {
  const encoded = value?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.replace(/^"|"$/g, ''));
    } catch {
      // Use the ordinary filename parameter if the encoded value is malformed.
    }
  }
  const plain = value?.match(/filename="?([^";]+)"?/i)?.[1];
  return plain || fallbackFilename;
}

export async function downloadAuthorizedPdf(url, fallbackFilename, options = {}) {
  const response = await withAuthRefresh(() => api.get(url, {
    params: options.params,
    responseType: 'blob',
    signal: options.signal,
  }));
  const rawBlob = response.data;
  const responseContentType = response.headers?.['content-type']
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();

  if (rawBlob instanceof Blob && (responseContentType === 'application/json' || rawBlob.type === 'application/json')) {
    const text = await rawBlob.text();
    let message = 'The report could not be downloaded.';
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.message === 'string') message = parsed.message;
    } catch {
      // Ignore parse errors and show the generic download error.
    }
    throw new Error(message);
  }
  if (!(rawBlob instanceof Blob) || (responseContentType || rawBlob.type).split(';', 1)[0].trim().toLowerCase() !== 'application/pdf') {
    throw new Error('The server did not return a PDF report.');
  }
  if (!rawBlob.size || await rawBlob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('The report file is not a valid PDF.');
  }

  const filename = filenameFromDisposition(
    response.headers?.['content-disposition'],
    fallbackFilename
  );
  const objectUrl = URL.createObjectURL(new Blob([rawBlob], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.hidden = true;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}
