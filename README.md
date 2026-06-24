# 🚀 TeleDrive

**Cloud Storage Powered by Telegram**

Transform Telegram's unlimited cloud into a modern, Google Drive-like file management experience. Upload, organize, encrypt, and share files — all backed by Telegram's infinite storage.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 📁 **Virtual Filesystem** | Folders, subfolders, breadcrumbs — Telegram has no folders, but TeleDrive does |
| ⬆️ **Auto-Chunking** | Files > 2GB automatically split and merge transparently |
| 🔐 **E2E Encryption** | Optional AES-256-GCM with Argon2id key derivation |
| 🔗 **Share Links** | Password-protected, expiring, download-limited share links |
| 🔍 **Instant Search** | Search by name, extension, tags, date, size |
| 🌗 **Dark/Light Mode** | Beautiful UI inspired by Linear, Raycast, Google Drive |
| 🖥️ **Cross-Platform** | Web + Windows + macOS via Tauri 2 |
| 📱 **PWA Support** | Install as a progressive web app on any device |
| 🔄 **Desktop Sync** | Watch folders and auto-sync changes |
| 📊 **Storage Analytics** | Visual breakdown of storage by file type |

## 🏗️ Architecture

```
teledrive/
├── apps/
│   ├── web/          # Next.js 15 (React 19, Tailwind, shadcn/ui)
│   ├── server/       # Fastify 5 (REST API, WebSocket, BullMQ)
│   └── desktop/      # Tauri 2 (Rust backend, native sync)
├── packages/
│   ├── db/           # Drizzle ORM + PostgreSQL schema
│   ├── sdk/          # API client + shared TypeScript types
│   ├── crypto/       # AES-256-GCM, Argon2, SHA-256
│   └── config/       # Shared ESLint, TypeScript, Prettier
├── docker/           # Dockerfiles, Compose, NGINX
└── docs/             # Architecture, API, deployment docs
```

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS 3, shadcn/ui |
| **State** | Zustand, TanStack Query |
| **Backend** | Fastify 5, TypeScript, Zod |
| **Database** | PostgreSQL 16, Drizzle ORM |
| **Cache/Queue** | Redis 7, BullMQ |
| **Storage** | Telegram Cloud (MTProto via GramJS) |
| **Desktop** | Tauri 2, Rust |
| **Auth** | Telegram MTProto, JWT, Refresh Token Rotation |
| **Encryption** | AES-256-GCM, Argon2id |
| **Deploy** | Docker, NGINX, GitHub Actions |

## 🚀 Quick Start

### Prerequisites

- Node.js ≥ 20
- pnpm ≥ 9
- Docker & Docker Compose
- Telegram API credentials from [my.telegram.org](https://my.telegram.org)

### Setup

```bash
# Clone the repository
git clone https://github.com/your-org/teledrive.git
cd teledrive

# Copy environment file
cp .env.example .env
# Edit .env with your Telegram API credentials

# Start infrastructure (Postgres + Redis)
docker compose -f docker/docker-compose.yml up -d postgres redis

# Install dependencies
pnpm install

# Run database migrations
pnpm db:push

# Start development servers
pnpm dev
```

The app will be available at:
- **Web**: http://localhost:3000
- **API**: http://localhost:4000
- **API Docs**: http://localhost:4000/docs

### Docker (Production)

```bash
# Build and start all services
docker compose -f docker/docker-compose.yml up -d

# Access at http://localhost
```

## 📐 Database Schema

12 normalized tables covering:
- **Users** — Telegram identity, storage tracking, encryption settings
- **Sessions** — Encrypted MTProto sessions, device tracking, trust management
- **Folders** — Virtual filesystem with materialized paths
- **Files** — Metadata, Telegram message references, chunking state
- **Chunks** — Per-chunk Telegram message IDs and checksums
- **File Versions** — Version history with independent storage references
- **Shares** — Permission-based sharing with password protection and expiry
- **Tags** — User-defined tags with file/folder junction tables
- **Audit Logs** — Comprehensive action logging with JSONB metadata
- **Sync Queue** — Device sync operations with conflict detection
- **Devices** — Registered sync-capable devices
- **Notifications** — Typed notification system
- **Recent Files** — Access tracking for quick access

## 🔒 Security

- **Authentication**: Telegram MTProto with encrypted session storage
- **Authorization**: JWT with refresh token rotation
- **Encryption**: Optional AES-256-GCM with Argon2id key derivation
- **Transport**: HTTPS/WSS, CORS, CSRF double-submit cookies
- **API**: Rate limiting (Redis-backed), Zod validation, SQL injection prevention
- **Headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options
- **Checksums**: SHA-256 verification at chunk and file level
- **Sessions**: Device management, trusted devices, session revocation
- **Audit**: Comprehensive logging of all user actions

## 📝 API Endpoints

### Auth
```
POST /api/v1/auth/telegram          — Login Widget callback
POST /api/v1/auth/mtproto/init      — Send verification code
POST /api/v1/auth/mtproto/verify    — Verify code & establish session
POST /api/v1/auth/refresh           — Refresh access token
POST /api/v1/auth/logout            — Logout current device
GET  /api/v1/auth/sessions          — List active sessions
```

### Files
```
POST /api/v1/files/upload           — Upload file (auto-chunking)
GET  /api/v1/files/:id              — Get file metadata
GET  /api/v1/files/:id/download     — Download file (auto-merge)
PATCH /api/v1/files/:id             — Update metadata
DELETE /api/v1/files/:id            — Move to trash
POST /api/v1/files/:id/favorite     — Toggle favorite
GET  /api/v1/files/recent           — Recent files
```

### Folders
```
POST /api/v1/folders                — Create folder
GET  /api/v1/folders/root           — Root folder contents
GET  /api/v1/folders/:id            — Folder contents + breadcrumb
```

### Search & Sharing
```
GET  /api/v1/search?q=...          — Full-text search with filters
POST /api/v1/shares                 — Create share link
GET  /api/v1/shares/:token          — Access shared resource
```

## 🧪 Testing

```bash
pnpm test          # Unit + integration tests
pnpm test:e2e      # End-to-end tests (Playwright)
pnpm typecheck     # TypeScript type checking
pnpm lint          # ESLint
pnpm format:check  # Prettier
```

## 📦 Deployment

See [docs/deployment.md](docs/deployment.md) for full deployment guide including:
- Docker Compose production setup
- NGINX SSL configuration
- Environment variable reference
- Horizontal scaling guide
- Monitoring with Prometheus + Grafana

## 📄 License

MIT
