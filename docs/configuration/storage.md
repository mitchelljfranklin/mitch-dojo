# Storage

Where uploaded files live — student photos and attachments, and the light/dark organization logos.

## Provider

| Provider | Fields | Notes |
|---|---|---|
| **Local disk** (default) | — | Files under `DATA_STORAGE_PATH`; ships with the container's volume |
| **S3** | Bucket, region, access key ID, secret access key | Any S3-compatible endpoint |
| **Azure Blob** | Connection string, container name | — |

The screen presents the three providers as radio-style cards with a short description and security note; only the selected provider's fields are shown. Secret fields show a **Configured** / **Not set** indicator (the value is never echoed back) and leaving the field blank keeps the stored secret.

Switching providers changes where *new* files go; existing files are **not** moved automatically (the screen shows a migration warning — keep the old provider's settings saved, plan a copy step with `aws s3 sync` / `azcopy`, or switch back to restore access).

A **Storage status** card shows the current provider, the last connection-test result for that provider with its timestamp (persisted from the **Test storage connection** probe, which writes, reads back and deletes a small probe file using the saved configuration; a result recorded for a different provider is not shown), and a summary of the scheduled orphan sweep: files older than one hour that no record references are deleted on each scheduler run (every 5 minutes with the built-in scheduler). The test attempt is audit-logged.

::: danger Credentials
Cloud credentials are AES-256-GCM encrypted at rest and never returned to the client. If `APP_ENCRYPTION_KEY` is rotated, saved credentials become undecryptable and storage stops working until re-entered.
:::

## File rules

| Setting | Default | Notes |
|---|---|---|
| **Max upload size** | 20 MB | Per file, 1–200 MB |
| **Allowed extensions** | pdf, png, jpg, jpeg, docx, xlsx | Comma-separated, lowercase, up to 30 entries from the supported set (pdf, png, jpg, jpeg, gif, webp, docx, xlsx) |

These rules live in the **Local disk & upload rules** card (stored in the `files` settings category) and are enforced by the upload consumers: student attachments and trainer verification documents check the saved size limit and extension list before saving. Logo/appearance uploads keep their own image-only checks, and learning images keep their image-only pipeline. Uploads are validated beyond the extension: dangerous MIME types are rejected and every supported extension requires its matching magic-byte signature, so renamed executables, HTML, SVG and other unsupported files don't get through.

## Files are served, never exposed

Photos and attachments are never public: they are served only through authenticated routes. The organization logo is the exception — its route is public because it appears on unauthenticated booking, portal, check-in, and login pages, and it only serves logo objects.

## Lifecycle

- **Deleting a student** deletes their photo and attachments from storage immediately.
- **Orphan sweep** — the scheduler collects every referenced storage key and deletes unreferenced files, so a crashed upload or a missed cleanup can't leak disk space.

## Test connection

The **Test storage connection** button writes, reads back, and deletes a small probe file using the **saved** configuration — save your changes first. It confirms credentials and container/bucket access before you rely on them for real uploads.

Requires `settings:manage`. Changes are audited.
