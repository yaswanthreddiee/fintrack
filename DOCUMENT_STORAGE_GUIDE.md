# Document Storage Guide

## Current Implementation
- Interface: `IDocumentStorageService`
- Implementation: `LocalDocumentStorageService` (`backend/src/FinTrack.Infrastructure/Storage/LocalDocumentStorageService.cs`)
- Location: `/var/fintrack/private_uploads` (Docker persistent volume `fintrack_uploads`), outside `wwwroot` and frontend assets.

## Security Rules
- Only `.pdf`, `.jpg`, `.jpeg`, `.png`, `.webp` accepted (max 10 MB).
- Stored using random UUID filenames (prevents path traversal and overwrites).
- Served exclusively through authenticated `GET /api/documents/{id}/download` with audit logging.
- Zero public bucket URLs allowed.

## Future Cloud Object Storage Migration
Implement `IDocumentStorageService` for S3-compatible storage (Cloudflare R2 / AWS S3 / Azure Blob) using a **private bucket** and server-side IAM credentials, then migrate existing files and verify SHA-256 checksums before switching.
