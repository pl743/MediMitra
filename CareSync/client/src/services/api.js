import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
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

function parseFilenameFromDisposition(disposition, fallbackFilename) {
  if (typeof disposition !== 'string') return fallbackFilename;
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)"?/i);
  if (!match?.[1]) return fallbackFilename;
  const cleaned = match[1].trim().replace(/[/\\?%*:|"<>]/g, '_');
  return cleaned || fallbackFilename;
}

export async function downloadAuthorizedPdf(url, fallbackFilename = 'lab-report.pdf') {
  const response = await withAuthRefresh(() => api.get(url, { responseType: 'blob' }));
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
    let message = 'The report could not be downloaded.';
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
    throw new Error('The downloaded PDF file is empty.');
  }
  if (await pdfBlob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('The downloaded file is not a valid PDF report.');
  }

  const filename = parseFilenameFromDisposition(
    response.headers?.['content-disposition'],
    fallbackFilename
  );
  const objectUrl = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return filename;
}
