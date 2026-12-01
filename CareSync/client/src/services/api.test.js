import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, downloadAuthorizedPdf, fetchAuthorizedPdfPreview } from './api.js';

test('rejects an HTML response instead of previewing it as a PDF', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob(['<html>Report not found</html>'], { type: 'text/html' }),
    headers: { 'content-type': 'text/html' },
  });

  try {
    await assert.rejects(
      fetchAuthorizedPdfPreview('/reports/example/preview'),
      /server did not return a PDF report/
    );
  } finally {
    api.get = originalGet;
  }
});

test('rejects non-PDF bytes when the response claims to be a PDF', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob(['<html>Proxy error</html>'], { type: 'application/pdf' }),
    headers: { 'content-type': 'application/pdf' },
  });

  try {
    await assert.rejects(
      fetchAuthorizedPdfPreview('/reports/example/preview'),
      /not a valid PDF/
    );
  } finally {
    api.get = originalGet;
  }
});

test('surfaces JSON report-preview errors instead of treating them as PDFs', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob([JSON.stringify({ message: 'Report file could not be retrieved' })], {
      type: 'application/json',
    }),
    headers: { 'content-type': 'application/json' },
  });

  try {
    await assert.rejects(
      fetchAuthorizedPdfPreview('/reports/example/preview'),
      { message: 'Report file could not be retrieved' }
    );
  } finally {
    api.get = originalGet;
  }
});

test('returns a validated PDF blob from the authenticated preview endpoint', async () => {
  const originalGet = api.get;
  const content = '%PDF-1.4\nvalid PDF';
  api.get = async (url, options) => {
    assert.equal(url, '/reports/example/preview');
    assert.equal(options.responseType, 'blob');
    assert.deepEqual(options.params, { revision: 2 });
    return {
      data: new Blob([content], { type: 'application/pdf' }),
      headers: { 'content-type': 'application/pdf' },
    };
  };

  try {
    const blob = await fetchAuthorizedPdfPreview('/reports/example/preview', {
      params: { revision: 2 },
    });
    assert.equal(blob.type, 'application/pdf');
    assert.equal(await blob.slice(0, 5).text(), '%PDF-');
  } finally {
    api.get = originalGet;
  }
});

test('downloads an authenticated PDF using its original response filename and revokes the Blob URL', async () => {
  const originalGet = api.get;
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;
  const clicks = [];
  const revoked = [];
  const link = {
    click: () => clicks.push(link),
    remove: () => {},
  };
  api.get = async (url, options) => {
    assert.equal(url, '/reports/example/download');
    assert.equal(options.responseType, 'blob');
    return {
      data: new Blob(['%PDF-1.4\nvalid PDF'], { type: 'application/pdf' }),
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': "attachment; filename=\"report.pdf\"; filename*=UTF-8''blood%20panel.pdf",
      },
    };
  };
  globalThis.document = {
    createElement: () => link,
    body: { append: () => {} },
  };
  globalThis.window = { setTimeout: (callback) => callback() };
  URL.createObjectURL = () => 'blob:report';
  URL.revokeObjectURL = (url) => revoked.push(url);

  try {
    await downloadAuthorizedPdf('/reports/example/download', 'fallback.pdf');
    assert.equal(link.download, 'blood panel.pdf');
    assert.equal(link.href, 'blob:report');
    assert.equal(clicks.length, 1);
    assert.deepEqual(revoked, ['blob:report']);
    assert.equal(api.defaults.withCredentials, true);
  } finally {
    api.get = originalGet;
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  }
});

test('surfaces a JSON API error from a Blob download response', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob([JSON.stringify({ message: 'Access denied' })], { type: 'application/json' }),
    headers: { 'content-type': 'application/json' },
  });

  try {
    await assert.rejects(
      downloadAuthorizedPdf('/reports/example/download', 'fallback.pdf'),
      { message: 'Access denied' }
    );
  } finally {
    api.get = originalGet;
  }
});
