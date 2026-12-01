# Report storage and deployment

Lab report PDFs are stored in the `medicalReports.files` and
`medicalReports.chunks` GridFS collections in the database selected by the
existing `MONGODB_URI`. Uploads and downloads stream through GridFS; the server
uses the operating system temporary directory only while handling an upload.
No Render disk or `REPORT_STORAGE_DIR` is required. `UPLOAD_MAX_SIZE_BYTES`
continues to cap report uploads.

## Migrating legacy report files

Run the migration from the server directory with `MONGODB_URI` set to the
intended Atlas database. Back up the database first and retain the original
files until migration is verified.

```powershell
npm run db:migrate-reports -- --source-dir="private/reports"
npm run db:migrate-reports -- --source-dir="private/reports" --apply
```

The first command is a dry run. The apply command copies valid PDFs into
GridFS, verifies the stored PDF signature and size, and then updates each
matching current, pending, or historical report reference. It is safe to rerun:
already referenced GridFS files are skipped, and an upload interrupted before
the database update is found by its stable migration key. Original files are
never removed. Missing or invalid source PDFs are reported and are not given a
replacement reference. For a different legacy directory, pass its path through
`--source-dir`.

The script does not inspect or migrate a database automatically at deployment.
Run it only against the database and local file directory that you have
confirmed. Render's ephemeral filesystem cannot supply a missing legacy file.

## Render and Vercel

Render needs the existing `MONGODB_URI`, JWT secrets, `CLIENT_ORIGIN`, and
other application settings. No new storage credential or encryption key is
required. Remove the old `REPORT_STORAGE_DIR` setting from Render after
deploying this version; it is no longer read.

Set Vercel's public build variable `VITE_API_BASE_URL` to the Render API origin
ending in `/api/v1`. Set Render's `CLIENT_ORIGIN` to the deployed Vercel site origin; production
startup now requires it rather than silently accepting localhost. The Vercel
SPA rewrite is in `client/vercel.json`; set the Vercel
project root to `client`.

Application-level AES-GCM encryption is not enabled. GridFS streaming keeps
PDFs out of normal Mongoose documents, and avoids sending unauthenticated
plaintext before a streaming GCM authentication tag can be verified.
