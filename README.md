<div align="center">
  
  <img src="https://upload.wikimedia.org/wikipedia/commons/8/82/Telegram_logo.svg" alt="Telegram Logo" width="120" />

  # 🌌 TeleDrive
  **Infinite Cloud Storage. Powered by Telegram.**

  [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
  [![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
  [![Fastify](https://img.shields.io/badge/Fastify-5-black?logo=fastify)](https://fastify.dev)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?logo=typescript)](https://www.typescriptlang.org/)
  
  *TeleDrive transforms your Telegram account into a premium, limitless, and highly optimized personal cloud storage drive. Stop paying for Google Drive or Dropbox.*
  
</div>

---

## ⚡ What makes TeleDrive unique?

Telegram is a messaging app, but under the hood, it offers **unlimited cloud storage** for its users. TeleDrive harnesses this infrastructure and wraps it in a stunning, modern web interface. 

But it's not just a wrapper. We've engineered TeleDrive to overcome Telegram's native limitations:

- 🚀 **Blazing Fast Streaming Uploads:** Unlike basic bots that buffer files into memory, TeleDrive streams your uploads directly through a high-performance Fastify backend using an 8-worker concurrent upload pipeline. Your files are uploaded at the maximum speed your connection allows.
- 🧩 **Auto-Chunking for Massive Files:** Telegram limits file sizes (2GB for free users, 4GB for premium). TeleDrive automatically and transparently chunks massive files, uploading them in pieces and seamlessly stitching them back together when you download or stream them.
- 📁 **True Virtual Filesystem:** Telegram has no concept of "folders." TeleDrive implements a complete virtual filesystem in PostgreSQL, giving you nested folders, breadcrumbs, and instant search capabilities.
- 🔒 **Ironclad Security:** Your Telegram session is encrypted using military-grade `AES-256-GCM` before it ever touches the database. 

## 💎 Premium Features (For Free)

| ✨ Feature | 📝 Description |
|---------|-------------|
| ♾️ **Unlimited Storage** | Store 10GB or 10TB. It's all free, backed by Telegram's distributed cloud. |
| 🎬 **Native Media Streaming** | Stream 4K videos, view PDFs, and listen to music directly in the browser without downloading the full file first. |
| 🔐 **E2E Encryption** | Optional client-side encryption ensures that even Telegram can't read your files. |
| 🔗 **Secure Sharing** | Generate password-protected, expiring share links for any file or folder. |
| 🌗 **Stunning UI** | A gorgeous, glassmorphic interface inspired by the best modern design systems. Built with Next.js 15, Tailwind, and Framer Motion. |

---

## 🏗️ The Stack

TeleDrive is a modern monorepo built for extreme performance and scalability:

*   **Frontend:** Next.js 15 (React 19), Tailwind CSS, Framer Motion, Zustand
*   **Backend:** Fastify 5, GramJS (Telegram MTProto), Node.js Streams
*   **Database:** PostgreSQL 16 managed via Drizzle ORM
*   **Caching & Sessions:** Redis 7

---

## 🚀 Get Started in 60 Seconds

### Prerequisites
- Node.js >= 20
- pnpm >= 9
- Docker & Docker Compose
- Telegram API credentials (get them instantly from [my.telegram.org](https://my.telegram.org))

### 1. Clone & Configure
```bash
git clone https://github.com/pranavv00/teledrive.git
cd teledrive

# Copy the example environment file
cp .env.example .env
```
*Edit your `.env` file to include your Telegram API credentials and secure secrets.*

### 2. Boot the Infrastructure
We use Docker to instantly spin up Postgres and Redis:
```bash
docker compose -f docker/docker-compose.yml up -d postgres redis
```

### 3. Install & Run
```bash
pnpm install
pnpm db:push
pnpm dev
```
🎉 **Your infinite cloud is now live at `http://localhost:3000`**

---

## 🐳 Production Deployment

Ready to host this on your own server? TeleDrive is fully containerized. 

Simply run:
```bash
cd docker
docker compose up -d --build
```
This will spin up the entire stack, including an NGINX reverse proxy ready for your domain and SSL certificates. 

---

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/pranavv00/teledrive/issues).

## 📄 License
MIT License - use it, modify it, break it, fix it!
