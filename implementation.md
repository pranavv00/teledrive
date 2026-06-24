# TeleDrive — Production Implementation Plan

Transform Telegram into a Google Drive-like experience. One codebase → Web + Windows + macOS.

---

## User Review Required

> [!IMPORTANT]
> **Desktop Framework Decision: Tauri 2 (Recommended)**
> Research confirms Tauri 2 is superior for this use case: ~10MB binary (vs Electron's 200MB+), 30-50MB RAM idle (vs 150-300MB+), capability-based security model, and Rust backend for high-performance crypto/chunking. The tradeoff is WebView inconsistency across OSes, but since we control our CSS pipeline with Tailwind, this is manageable.

> [!IMPORTANT]
> **MTProto Library: `telegram` (GramJS)**
> GramJS is the most mature JS MTProto library. While `teleproto` is a newer fork, GramJS has the largest community and widest usage for file operations. We'll use the `telegram` npm package with `StringSession` for session persistence. If GramJS proves unmaintained during development, `teleproto` is a drop-in replacement.

> [!WARNING]
> **Telegram API Credentials Required**
> You must register an application at [my.telegram.org](https://my.telegram.org) to get `api_id` and `api_hash`. These are required before authentication can work. Please confirm you have (or can obtain) these credentials.

> [!WARNING]
> **Telegram File Limits**
> Free accounts: 2GB per file. Premium: 4GB per file. Files exceeding these limits will be auto-chunked. Users will never see chunks — the virtual filesystem abstracts this completely.

## Open Questions

> [!IMPORTANT]
> 1. **Do you have Telegram API credentials** (`api_id` and `api_hash`) from [my.telegram.org](https://my.telegram.org)?
> 2. **Which Telegram account will serve as storage?** The user's own account (files go to "Saved Messages") or a dedicated storage channel/group?
> 3. **Do you want E2E encryption enabled by default** or opt-in per file/folder?
> 4. **Target PostgreSQL hosting** — local Docker, Supabase, Neon, or self-hosted?
> 5. **Domain name** for production deployment?
> 6. **Tailwind version preference** — Tailwind v3 or v4?

---

## Architecture Overview

```mermaid
graph TB
    subgraph "Client Layer"
        WEB["Next.js Web App<br/>(SSR + PWA)"]
        DESK["Tauri 2 Desktop App<br/>(Win + Mac)"]
    end

    subgraph "Shared Packages"
        UI["@teledrive/ui<br/>shadcn + React"]
        SDK["@teledrive/sdk<br/>API Client + Types"]
        CRYPTO["@teledrive/crypto<br/>AES-256-GCM + Argon2"]
    end

    subgraph "Backend"
        API["Fastify API Server<br/>(REST + WebSocket)"]
        WORKER["BullMQ Workers<br/>(Upload/Download/Sync)"]
        TG["Telegram Storage Layer<br/>(MTProto via GramJS)"]
    end

    subgraph "Data Layer"
        PG["PostgreSQL<br/>(Drizzle ORM)"]
        REDIS["Redis<br/>(Cache + Queues)"]
    end

    subgraph "Infrastructure"
        NGINX["NGINX Reverse Proxy"]
        DOCKER["Docker Compose"]
        PROM["Prometheus + Grafana"]
        SENTRY["Sentry Error Tracking"]
    end

    WEB --> API
    DESK --> API
    WEB --> UI
    DESK --> UI
    WEB --> SDK
    DESK --> SDK
    API --> PG
    API --> REDIS
    API --> TG
    WORKER --> REDIS
    WORKER --> TG
    WORKER --> PG
    NGINX --> WEB
    NGINX --> API
```

---

## Monorepo Structure

```
teledrive/
├── apps/
│   ├── web/                    # Next.js 15 web application
│   │   ├── src/
│   │   │   ├── app/            # App Router pages
│   │   │   ├── components/     # Web-specific components
│   │   │   ├── hooks/          # React hooks
│   │   │   ├── stores/         # Zustand stores
│   │   │   └── lib/            # Web utilities
│   │   ├── public/
│   │   ├── next.config.ts
│   │   └── package.json
│   │
│   ├── desktop/                # Tauri 2 desktop wrapper
│   │   ├── src-tauri/
│   │   │   ├── src/            # Rust backend
│   │   │   │   ├── main.rs
│   │   │   │   ├── commands/   # Tauri IPC commands
│   │   │   │   ├── sync/       # Folder sync engine (Rust)
│   │   │   │   ├── tray.rs     # System tray
│   │   │   │   └── updater.rs  # Auto-update logic
│   │   │   ├── tauri.conf.json
│   │   │   ├── capabilities/   # Tauri 2 capability files
│   │   │   └── Cargo.toml
│   │   └── package.json
│   │
│   └── server/                 # Fastify backend
│       ├── src/
│       │   ├── index.ts        # Server entry
│       │   ├── app.ts          # Fastify app factory
│       │   ├── config/         # Environment config
│       │   ├── modules/        # Feature modules
│       │   │   ├── auth/
│       │   │   │   ├── auth.controller.ts
│       │   │   │   ├── auth.service.ts
│       │   │   │   ├── auth.routes.ts
│       │   │   │   └── auth.schema.ts
│       │   │   ├── files/
│       │   │   ├── folders/
│       │   │   ├── shares/
│       │   │   ├── search/
│       │   │   ├── sync/
│       │   │   └── users/
│       │   ├── telegram/       # MTProto storage layer
│       │   │   ├── client.ts
│       │   │   ├── uploader.ts
│       │   │   ├── downloader.ts
│       │   │   └── chunker.ts
│       │   ├── workers/        # BullMQ workers
│       │   │   ├── upload.worker.ts
│       │   │   ├── download.worker.ts
│       │   │   └── sync.worker.ts
│       │   ├── middleware/     # Auth, CORS, rate limit
│       │   ├── plugins/       # Fastify plugins
│       │   └── lib/           # Shared utilities
│       ├── drizzle/
│       │   ├── schema/        # Database schema files
│       │   ├── migrations/    # Generated migrations
│       │   └── seed.ts
│       └── package.json
│
├── packages/
│   ├── ui/                    # Shared UI components
│   │   ├── src/
│   │   │   ├── components/    # shadcn/ui + custom
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   └── styles/
│   │   └── package.json
│   │
│   ├── sdk/                   # API client + shared types
│   │   ├── src/
│   │   │   ├── client.ts
│   │   │   ├── types/
│   │   │   └── validators/    # Zod schemas
│   │   └── package.json
│   │
│   ├── crypto/                # Encryption utilities
│   │   ├── src/
│   │   │   ├── aes.ts
│   │   │   ├── argon2.ts
│   │   │   ├── checksum.ts
│   │   │   └── keys.ts
│   │   └── package.json
│   │
│   ├── config/                # Shared ESLint, TS configs
│   │   ├── eslint/
│   │   ├── typescript/
│   │   └── prettier/
│   │
│   └── db/                    # Drizzle schema + client (shared)
│       ├── src/
│       │   ├── schema/
│       │   ├── client.ts
│       │   └── types.ts
│       └── package.json
│
├── docker/
│   ├── Dockerfile.server
│   ├── Dockerfile.web
│   ├── docker-compose.yml
│   ├── docker-compose.prod.yml
│   └── nginx/
│       └── nginx.conf
│
├── .github/
│   └── workflows/
│       ├── ci.yml
│       ├── deploy.yml
│       └── release-desktop.yml
│
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── deployment.md
│   ├── contributing.md
│   └── security.md
│
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
├── .env.example
├── .husky/
├── commitlint.config.ts
└── README.md
```

---

## Proposed Changes

### Phase 1: Architecture & Monorepo Foundation

#### [NEW] Root monorepo configuration

- `package.json` — root workspace with scripts for dev, build, lint, test
- `pnpm-workspace.yaml` — workspace packages definition
- `turbo.json` — Turborepo pipeline configuration with proper caching
- `.env.example` — all environment variables documented
- `.gitignore` — comprehensive ignore patterns
- `.husky/` — pre-commit (lint-staged), commit-msg (commitlint)
- `commitlint.config.ts` — conventional commit enforcement

#### [NEW] `packages/config/` — Shared configurations

- `typescript/base.json` — strict TypeScript base config (no `any`, strict mode)
- `eslint/base.js` — shared ESLint rules
- `prettier/.prettierrc` — code formatting rules

---

### Phase 2: Database Schema (`packages/db/`)

#### [NEW] `packages/db/src/schema/users.ts`
```
- users table: id, telegramId, firstName, lastName, username, avatarUrl,
  phone, isPremium, storageUsed, encryptionEnabled, encryptionSalt,
  createdAt, updatedAt, lastActiveAt
```

#### [NEW] `packages/db/src/schema/sessions.ts`
```
- sessions table: id, userId, telegramSession (encrypted StringSession),
  deviceId, deviceName, ipAddress, userAgent, isActive, isTrusted,
  lastUsedAt, expiresAt, createdAt
```

#### [NEW] `packages/db/src/schema/folders.ts`
```
- folders table: id, userId, name, parentId (self-ref), path (materialized path),
  depth, color, icon, isPinned, isFavorite, isTrash, trashedAt,
  sortOrder, createdAt, updatedAt
- Indexes on: userId+parentId, userId+path, userId+isTrash
```

#### [NEW] `packages/db/src/schema/files.ts`
```
- files table: id, userId, folderId, name, extension, mimeType, size,
  telegramMessageId, telegramChatId, isChunked, chunkCount, totalChunks,
  checksum (SHA-256), encryptionIv, encryptionTag, isEncrypted,
  thumbnailMessageId, isPinned, isFavorite, isTrash, trashedAt,
  version, ocrText, createdAt, updatedAt
- Indexes on: userId+folderId, userId+extension, userId+isTrash, name (GIN trigram)
```

#### [NEW] `packages/db/src/schema/chunks.ts`
```
- chunks table: id, fileId, chunkIndex, telegramMessageId, telegramChatId,
  size, checksum, encryptionIv, encryptionTag, uploadedAt
- Index on: fileId+chunkIndex
```

#### [NEW] `packages/db/src/schema/file-versions.ts`
```
- fileVersions table: id, fileId, versionNumber, telegramMessageId,
  size, checksum, changeNote, createdAt, createdBy
```

#### [NEW] `packages/db/src/schema/shares.ts`
```
- shares table: id, fileId, folderId, ownerId, sharedWithUserId,
  shareToken (unique), permission (viewer/editor/owner), isPublic,
  password (hashed), expiresAt, maxDownloads, downloadCount,
  isActive, createdAt
```

#### [NEW] `packages/db/src/schema/tags.ts`
```
- tags table: id, userId, name, color
- fileTags junction: fileId, tagId
- folderTags junction: folderId, tagId
```

#### [NEW] `packages/db/src/schema/audit-logs.ts`
```
- auditLogs table: id, userId, action (enum), targetType, targetId,
  metadata (JSONB), ipAddress, userAgent, createdAt
```

#### [NEW] `packages/db/src/schema/sync-queue.ts`
```
- syncQueue table: id, userId, deviceId, action (create/update/delete),
  targetType, targetId, payload (JSONB), status, retryCount,
  processedAt, createdAt
```

#### [NEW] `packages/db/src/schema/devices.ts`
```
- devices table: id, userId, name, platform, lastSyncAt, syncFolderPath,
  isActive, createdAt
```

#### [NEW] `packages/db/src/schema/notifications.ts`
```
- notifications table: id, userId, type, title, message, metadata (JSONB),
  isRead, createdAt
```

#### [NEW] `packages/db/src/schema/recent-files.ts`
```
- recentFiles table: id, userId, fileId, accessedAt
- Composite unique on: userId+fileId (upsert on access)
```

---

### Phase 3: Authentication (`apps/server/src/modules/auth/`)

#### [NEW] `auth.service.ts`
- Telegram Login Widget verification (HMAC-SHA256)
- MTProto session initialization via GramJS `TelegramClient`
- Phone number + verification code flow for MTProto
- 2FA password support
- Session creation with encrypted StringSession storage
- Refresh token rotation (JWT access + opaque refresh)
- Device registration and trust management
- Logout (single device / all devices)
- Session revocation

#### [NEW] `auth.controller.ts` + `auth.routes.ts`
```
POST /api/v1/auth/telegram          — Login Widget callback
POST /api/v1/auth/mtproto/init      — Start MTProto flow (send code)
POST /api/v1/auth/mtproto/verify    — Verify code
POST /api/v1/auth/mtproto/2fa       — 2FA password
POST /api/v1/auth/refresh           — Refresh tokens
POST /api/v1/auth/logout            — Logout current device
POST /api/v1/auth/logout-all        — Logout all devices
GET  /api/v1/auth/sessions          — List active sessions
DELETE /api/v1/auth/sessions/:id    — Revoke specific session
POST /api/v1/auth/devices/trust     — Trust a device
```

---

### Phase 4: Telegram Storage Layer (`apps/server/src/telegram/`)

#### [NEW] `client.ts` — MTProto Client Manager
- Per-user TelegramClient instances (pooled, recycled)
- Reconnection handling, connection health checks
- Rate limit awareness (Telegram imposes FloodWait)
- Session restoration from encrypted database store

#### [NEW] `uploader.ts` — File Upload Engine
- Single-file upload to Saved Messages (or configured chat)
- Automatic chunking for files > 2GB (or > 4GB for Premium)
- Each chunk uploaded as separate message with metadata caption
- Progress callbacks per chunk
- Retry logic with exponential backoff
- Concurrent chunk uploads (configurable workers, max 10)
- Returns `telegramMessageId` and `telegramChatId` per chunk

#### [NEW] `downloader.ts` — File Download Engine
- Single-file download by `messageId`
- Multi-chunk parallel download and reassembly
- Checksum verification per chunk and for merged file
- Progress callbacks
- Resume support (track last successful chunk)
- Stream-based for memory efficiency

#### [NEW] `chunker.ts` — Chunk Manager
- Determines if file needs chunking based on size + account type
- Splits file into optimal chunk sizes (1.5GB default, configurable)
- Generates per-chunk checksums
- Tracks chunk ordering metadata
- Merge logic for downloads

---

### Phase 5: Backend APIs (`apps/server/src/modules/`)

#### [NEW] `files/` module
```
POST   /api/v1/files/upload         — Initiate upload (returns presigned upload ID)
POST   /api/v1/files/upload/:id/chunk — Upload a chunk
POST   /api/v1/files/upload/:id/complete — Finalize upload
GET    /api/v1/files/:id            — Get file metadata
GET    /api/v1/files/:id/download   — Download file (streaming)
GET    /api/v1/files/:id/preview    — Get preview/thumbnail
PATCH  /api/v1/files/:id            — Update file metadata (rename, move, tag)
DELETE /api/v1/files/:id            — Trash file
POST   /api/v1/files/:id/restore    — Restore from trash
DELETE /api/v1/files/:id/permanent  — Permanent delete
POST   /api/v1/files/:id/copy       — Copy file
POST   /api/v1/files/:id/favorite   — Toggle favorite
POST   /api/v1/files/:id/pin        — Toggle pin
GET    /api/v1/files/recent         — Recent files
GET    /api/v1/files/favorites      — Favorited files
GET    /api/v1/files/trash          — Trashed files
POST   /api/v1/files/bulk           — Bulk operations (move, delete, tag)
```

#### [NEW] `folders/` module
```
POST   /api/v1/folders              — Create folder
GET    /api/v1/folders/:id          — Get folder with children
GET    /api/v1/folders/:id/tree     — Get folder tree (recursive)
PATCH  /api/v1/folders/:id          — Update folder (rename, move, color)
DELETE /api/v1/folders/:id          — Trash folder (recursive)
POST   /api/v1/folders/:id/restore  — Restore folder
GET    /api/v1/folders/root         — Get root folder contents
GET    /api/v1/folders/breadcrumb/:id — Get breadcrumb path
```

#### [NEW] `search/` module
```
GET    /api/v1/search               — Full-text search
  Query params: q, type, extension, folder, dateFrom, dateTo,
  sizeMin, sizeMax, tags[], favorites, sortBy, sortDir, page, limit
```

#### [NEW] `shares/` module
```
POST   /api/v1/shares               — Create share link
GET    /api/v1/shares/:token        — Access shared resource (public)
PATCH  /api/v1/shares/:id           — Update share settings
DELETE /api/v1/shares/:id           — Revoke share
GET    /api/v1/shares/my            — List my shares
POST   /api/v1/shares/:id/download  — Download shared file (validates password/expiry)
```

#### [NEW] `sync/` module
```
GET    /api/v1/sync/changes         — Get pending changes since cursor
POST   /api/v1/sync/ack             — Acknowledge processed changes
POST   /api/v1/sync/conflict        — Resolve sync conflict
WebSocket /ws/sync                  — Real-time sync channel
```

#### [NEW] `users/` module
```
GET    /api/v1/users/me             — Current user profile
PATCH  /api/v1/users/me             — Update profile/settings
GET    /api/v1/users/me/storage     — Storage usage breakdown
GET    /api/v1/users/me/devices     — List devices
DELETE /api/v1/users/me/devices/:id — Remove device
GET    /api/v1/users/me/audit-log   — Audit log
```

#### [NEW] Server middleware stack
- `authenticate` — JWT verification, session validation
- `rateLimit` — Redis-backed sliding window (100 req/min default, 10 req/min for auth)
- `csrf` — Double-submit cookie pattern
- `cors` — Strict origin whitelist
- `helmet` — Security headers (CSP, HSTS, X-Frame-Options)
- `compression` — gzip/brotli
- `requestLogger` — Structured JSON logging (pino)

---

### Phase 6: Frontend (`apps/web/` + `packages/ui/`)

#### [NEW] `packages/ui/` — Shared Component Library
Built on shadcn/ui primitives + custom components:

**Layout Components:**
- `AppShell` — Main layout with sidebar, header, content area
- `Sidebar` — Navigation sidebar with folder tree, quick access
- `Header` — Search bar, user menu, notifications, view toggles
- `Breadcrumb` — Dynamic folder navigation

**File Components:**
- `FileGrid` — Grid view with thumbnails (virtualized)
- `FileList` — List/table view (TanStack Table, virtualized)
- `FileCard` — Individual file card with thumbnail, name, metadata
- `FileRow` — Individual file row for list view
- `FileIcon` — Dynamic icon based on mime type
- `FilePreview` — Modal/sheet for file preview (PDF, image, video, audio, code, markdown)
- `FileContextMenu` — Right-click actions
- `FileDragOverlay` — Drag-and-drop visual feedback

**Upload Components:**
- `UploadZone` — Drop zone with drag detection
- `UploadProgress` — Per-file and overall progress
- `UploadQueue` — Queue sidebar/panel showing all active transfers

**Folder Components:**
- `FolderTree` — Collapsible tree navigation
- `CreateFolderDialog` — New folder modal
- `MoveDialog` — Move files/folders picker

**Share Components:**
- `ShareDialog` — Share link creation/management
- `PermissionSelector` — Viewer/Editor/Owner dropdown

**Search Components:**
- `SearchCommand` — Command palette (⌘K) inspired by Raycast
- `SearchFilters` — Advanced filter sidebar
- `SearchResults` — Results with highlighting

**Settings Components:**
- `SettingsLayout` — Tab-based settings page
- `StorageUsage` — Visual storage breakdown
- `DeviceList` — Active devices with revoke
- `ThemeToggle` — Dark/light/system

#### [NEW] `apps/web/src/app/` — Pages (App Router)

```
/                           — Dashboard (recent files, quick access, storage)
/drive                      — Main file browser (My Drive)
/drive/folder/[id]          — Folder contents
/shared                     — Shared with me
/recent                     — Recent files
/favorites                  — Favorited items
/trash                      — Trash
/search                     — Search results
/settings                   — Settings
/settings/account           — Account settings
/settings/encryption        — Encryption settings
/settings/sync              — Sync settings
/settings/devices           — Device management
/settings/appearance        — Theme & display
/settings/shortcuts         — Keyboard shortcuts
/login                      — Login page
/share/[token]              — Public share view
```

#### [NEW] `apps/web/src/stores/` — Zustand Stores
- `useAuthStore` — Auth state, user profile, tokens
- `useFileStore` — Current directory, selected files, clipboard
- `useUploadStore` — Upload queue, progress, status
- `useSearchStore` — Search query, filters, results
- `useSettingsStore` — Theme, view mode, sort preferences
- `useSyncStore` — Sync status, conflicts

#### [NEW] `apps/web/src/hooks/` — TanStack Query Hooks
- `useFiles` — Fetch folder contents (infinite query with pagination)
- `useFile` — Single file metadata
- `useUpload` — Upload mutations with progress
- `useDownload` — Download with progress
- `useFolders` — Folder tree query
- `useSearch` — Debounced search query
- `useShares` — Share management queries
- `useStorageUsage` — Storage stats

#### Design System
- **Colors**: Slate/zinc-based neutral palette, blue accent (like Linear)
- **Typography**: Inter font family
- **Dark mode**: CSS variables + `next-themes`
- **Animations**: Framer Motion for page transitions, list reordering, file operations
- **Responsive**: Mobile-first breakpoints (sm/md/lg/xl)
- **PWA**: Service worker, manifest.json, offline page

---

### Phase 7: Desktop Application (`apps/desktop/`)

#### [NEW] Tauri 2 Configuration
- `tauri.conf.json` — Window config, CSP, capabilities, updater
- `capabilities/` — Granular permission files (fs, notification, shell, dialog)

#### [NEW] Rust Backend (`src-tauri/src/`)
- `tray.rs` — System tray with upload status, quick actions
- `sync/engine.rs` — File system watcher (notify crate), change detection
- `sync/resolver.rs` — Conflict resolution logic
- `commands/fs.rs` — Native file system IPC commands
- `commands/notifications.rs` — Native OS notifications
- `updater.rs` — Tauri auto-updater integration

#### Desktop Features
- Native file drag-and-drop from OS
- System tray icon with sync status indicator
- Background uploads continue when window closed
- Auto-start on login (optional)
- Native notifications for upload complete, share received
- Folder sync: watch a local folder, mirror to TeleDrive
- Offline cache: keep recently accessed files locally

---

### Phase 8: Sync Engine

#### [NEW] `apps/server/src/workers/sync.worker.ts`
- BullMQ worker for processing sync queue
- Watches for file changes from desktop clients
- Conflict detection (last-write-wins with user override option)
- Batched sync operations for efficiency

#### [NEW] WebSocket Server
- Real-time file system event broadcasting
- Per-user channels (authenticated via JWT)
- Events: file_created, file_updated, file_deleted, folder_created, etc.
- Client-side optimistic updates with server confirmation

---

### Phase 9: Encryption (`packages/crypto/`)

#### [NEW] `aes.ts`
- AES-256-GCM encryption/decryption
- Streaming encryption for large files
- IV generation (12 bytes, random per operation)
- Authentication tag handling

#### [NEW] `argon2.ts`
- Key derivation from user password
- Argon2id with tuned parameters (memory: 64MB, iterations: 3, parallelism: 4)
- Salt generation and storage

#### [NEW] `checksum.ts`
- SHA-256 checksum generation (streaming for large files)
- Chunk-level and file-level verification
- Tamper detection comparison

#### [NEW] `keys.ts`
- Key wrapping for multi-device access
- Key never stored — derived on-demand from password
- Session key cache (in-memory only, cleared on logout)

---

### Phase 10: Sharing

- Share link generation with cryptographically random tokens
- Password protection (bcrypt hashed)
- Expiry timestamps with automatic cleanup (cron job)
- Download count limits
- Permission levels enforced at API layer
- Public share pages (SSR for SEO, preview without login)

---

### Phase 11: Offline Mode

- Service Worker with Workbox for PWA caching
- IndexedDB for local file metadata cache
- Upload queue persisted in IndexedDB
- Network status detection
- Automatic retry with exponential backoff
- Conflict resolution UI when reconnecting

---

### Phase 12: Testing

#### Unit Tests (Vitest)
- All service functions
- Encryption/decryption round-trips
- Chunking logic
- Schema validations

#### Integration Tests
- API endpoints (supertest/fastify inject)
- Database operations
- Upload/download flows

#### E2E Tests (Playwright)
- Login flow
- File upload and download
- Folder navigation
- Search
- Sharing

#### Load Tests (k6)
- 10,000 concurrent user simulation
- API response time benchmarks
- Upload throughput

---

### Phase 13: Production Deployment

#### [NEW] Docker Configuration
- `Dockerfile.server` — Multi-stage build, distroless base
- `Dockerfile.web` — Next.js standalone output
- `docker-compose.yml` — Development (server, web, postgres, redis)
- `docker-compose.prod.yml` — Production (+ nginx, prometheus, grafana)

#### [NEW] NGINX Configuration
- Reverse proxy for API + web
- SSL termination
- gzip/brotli compression
- Rate limiting at edge
- WebSocket proxy

#### [NEW] Monitoring
- Prometheus metrics endpoint in Fastify
- Grafana dashboards (request latency, error rate, upload throughput)
- Sentry for error tracking (server + client)
- Structured JSON logging with correlation IDs

#### [NEW] CI/CD (`.github/workflows/`)
- `ci.yml` — Lint, type-check, test on PR
- `deploy.yml` — Deploy to production on merge to main
- `release-desktop.yml` — Build and sign desktop apps, publish to GitHub Releases

---

## Verification Plan

### Automated Tests
```bash
# Unit + Integration tests
pnpm turbo test

# E2E tests
pnpm turbo test:e2e

# Type checking
pnpm turbo typecheck

# Linting
pnpm turbo lint
```

### Manual Verification
1. Login with Telegram account
2. Upload a file > 2GB → verify chunking is invisible
3. Create folder hierarchy → verify virtual filesystem
4. Search by name, tag, extension → verify results
5. Generate share link → access in incognito
6. Enable encryption → upload + download → verify decryption
7. Desktop sync folder → add file locally → verify it appears in web
8. Kill network → queue upload → restore network → verify retry
9. Dark/light mode toggle → verify all components
10. Load test with k6 → verify < 100ms p95

---

## Implementation Order

| Phase | Deliverable | Est. Files |
|-------|------------|-----------|
| 1 | Monorepo + configs | ~15 |
| 2 | Database schema + migrations | ~20 |
| 3 | Authentication system | ~15 |
| 4 | Telegram storage layer | ~10 |
| 5 | Backend API modules | ~40 |
| 6 | Frontend UI + pages | ~80 |
| 7 | Desktop app | ~15 |
| 8 | Sync engine | ~10 |
| 9 | Encryption layer | ~8 |
| 10 | Sharing system | ~10 |
| 11 | Offline mode | ~8 |
| 12 | Test suites | ~30 |
| 13 | Docker + CI/CD + docs | ~20 |
| **Total** | | **~280 files** |

> [!CAUTION]
> This is a substantial application (~280 production files). Each phase produces working, tested code. I will build incrementally, ensuring each phase compiles and is functional before moving to the next. Expect this to take significant implementation time.
