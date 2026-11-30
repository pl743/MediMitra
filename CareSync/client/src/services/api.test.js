import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, downloadAuthorizedPdf } from './api.js';

test('does not save an HTML response as a PDF', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob(['<html>Report not found</html>'], { type: 'text/html' }),
    headers: { 'content-type': 'text/html' },
  });

  try {
    await assert.rejects(
      downloadAuthorizedPdf('/reports/example/download'),
      /server did not return a PDF report/
    );
  } finally {
    api.get = originalGet;
  }
});

test('does not save non-PDF bytes when the response claims to be a PDF', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob(['<html>Proxy error</html>'], { type: 'application/pdf' }),
    headers: { 'content-type': 'application/pdf' },
  });

  try {
    await assert.rejects(
      downloadAuthorizedPdf('/reports/example/download'),
      /not a valid PDF report/
    );
  } finally {
    api.get = originalGet;
  }
});

test('surfaces JSON report-download errors instead of saving them as PDFs', async () => {
  const originalGet = api.get;
  api.get = async () => ({
    data: new Blob([JSON.stringify({ message: 'Report file could not be retrieved' })], {
      type: 'application/json',
    }),
    headers: { 'content-type': 'application/json' },
  });

  try {
    await assert.rejects(
      downloadAuthorizedPdf('/reports/example/download'),
      { message: 'Report file could not be retrieved' }
    );
  } finally {
    api.get = originalGet;
  }
});
