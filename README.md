# 🥩 Waroeng AI Assistant
> WhatsApp AI Chatbot untuk Customer Experience — Waroeng Steak & Shake

---

## 🎯 Overview

Chatbot AI berbasis WhatsApp yang membantu konsumen dalam 3 layanan utama:
- **Reservasi** — Booking meja di outlet
- **Pesanan Online** — Kirim link order langsung ke konsumen
- **Big Order** — Tangani pesanan besar / catering / event

Dibangun dengan **Evolution API** (dev/MVP) dan siap migrasi ke **WhatsApp Cloud API** resmi Meta.

---

## 🛠 Tech Stack

| Layer | Teknologi |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| Framework | Express.js |
| AI/LLM | OpenAI GPT-4o-mini |
| WhatsApp | Evolution API |
| Database | PostgreSQL 16 |
| Cache/Session | Redis 7 |
| Queue | BullMQ |
| Deployment | Docker + Docker Compose |

---

## 🚀 Quick Start (Development)

### Prerequisites
- Node.js 20+
- Docker Desktop (untuk PostgreSQL & Redis)

### 1. Clone & Install
```bash
cd d:\aicxperience
npm install
```

### 2. Setup Environment
```bash
cp .env.example .env
# Edit .env — isi OPENAI_API_KEY, EVOLUTION_API_KEY, dll
```

### 3. Jalankan Database
```bash
# Jalankan PostgreSQL & Redis via Docker
docker run -d --name waroeng_pg \
  -e POSTGRES_DB=waroeng_ai \
  -e POSTGRES_USER=waroeng \
  -e POSTGRES_PASSWORD=waroeng123 \
  -p 5432:5432 postgres:16-alpine

docker run -d --name waroeng_redis \
  -p 6379:6379 redis:7-alpine
```

### 4. Jalankan Development Server
```bash
npm run dev
```

Server berjalan di: `http://localhost:3000`

### 5. Seed Data Outlet
```bash
npm run seed
```

---

## ⚙️ Setup Evolution API

1. Install Evolution API di VPS atau lokal:
   ```bash
   docker run -d --name evolution-api \
     -p 8080:8080 \
     -e AUTHENTICATION_API_KEY=your-key-here \
     atendai/evolution-api:latest
   ```

2. Buka `http://localhost:8080` → buat instance baru (nama: `waroeng-official`)

3. Scan QR Code dengan nomor WhatsApp official Waroeng

4. Set webhook URL ke: `http://your-server:3000/webhook/evolution`

5. Isi `.env`:
   ```
   EVOLUTION_API_URL=http://localhost:8080
   EVOLUTION_API_KEY=your-key-here
   EVOLUTION_INSTANCE_NAME=waroeng-official
   ```

---

## 📡 API Endpoints

### Webhook (Evolution API)
```
POST /webhook/evolution     ← Terima pesan dari Evolution API
```

### Admin API (butuh header: `x-api-key: <ADMIN_API_KEY>`)

#### Outlets
```
GET    /api/outlets              List semua outlet aktif
GET    /api/outlets/:id          Detail outlet
POST   /api/outlets              Tambah outlet baru
PUT    /api/outlets/:id          Update outlet
GET    /api/outlets/search?q=xxx Cari outlet
```

#### Orders & Reservations
```
GET    /api/reservations               List semua reservasi
POST   /api/reservations/:id/confirm   Konfirmasi reservasi
DELETE /api/reservations/:id           Batalkan reservasi

GET    /api/orders                     List online orders
PUT    /api/orders/:id/status          Update status order

GET    /api/big-orders                 List big order inquiries
PUT    /api/big-orders/:id             Update / assign big order
```

#### Analytics
```
GET    /api/analytics/overview         Dashboard overview stats
GET    /api/analytics/conversations    Trend percakapan per hari
```

#### Health
```
GET    /health                         Server health check
```

---

## 🔔 Kasir Notification Flow

```
Konsumen order/reservasi
       │
       ▼
AI kirim notif WA ke nomor kasir outlet
       │
       ▼ (setiap 1 menit jika belum dikonfirmasi)
Reminder #1, #2, #3...
       │
       ▼ (setelah 5x tidak respons)
Eskalasi ke Manager
```

Kasir konfirmasi dengan reply:
- `"OK abc12345"` → Konfirmasi
- `"TOLAK abc12345"` → Tolak / batalkan

---

## 📂 Struktur Project

```
src/
├── index.ts                    # Entry point
├── config/
│   ├── env.ts                  # Environment config (Zod validated)
│   ├── database.ts             # PostgreSQL pool
│   └── redis.ts                # Redis + session store
├── types/
│   ├── index.ts                # Semua TypeScript types
│   └── whatsapp.types.ts       # WA / Evolution API types
├── database/
│   ├── migrate.ts              # DB migrations
│   └── seed.ts                 # Seed data outlet
├── services/
│   ├── conversation.service.ts # 🧠 Otak chatbot — state machine
│   ├── ai.service.ts           # OpenAI integration + intent detection
│   ├── whatsapp.service.ts     # Evolution API wrapper
│   ├── notification.service.ts # Kasir notification + BullMQ queue
│   ├── outlet.service.ts       # Outlet data & routing
│   ├── reservation.service.ts  # Reservation CRUD
│   ├── order.service.ts        # Online order CRUD
│   └── bigorder.service.ts     # Big order CRUD
├── api/
│   ├── middlewares/
│   │   ├── auth.middleware.ts  # Admin API auth
│   │   └── webhook-verify.ts   # Webhook signature verification
│   ├── controllers/
│   │   ├── webhook.controller.ts
│   │   ├── outlet.controller.ts
│   │   ├── order.controller.ts
│   │   └── analytics.controller.ts
│   └── routes/
│       ├── webhook.routes.ts
│       ├── outlet.routes.ts
│       ├── order.routes.ts
│       └── analytics.routes.ts
└── utils/
    ├── logger.ts               # Pino structured logging
    ├── date.utils.ts           # Indonesian date/time parser
    └── phone.utils.ts          # Phone normalization
```

---

## 🐳 Production Deployment (Docker)

```bash
# Buat .env dari template
cp .env.example .env
# Edit .env dengan nilai production

# Jalankan semua services
docker-compose up -d

# Cek logs
docker-compose logs -f app
```

---

## 📝 Environment Variables

| Key | Keterangan |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection URL |
| `EVOLUTION_API_URL` | URL Evolution API server |
| `EVOLUTION_API_KEY` | API key Evolution API |
| `EVOLUTION_INSTANCE_NAME` | Nama instance WA di Evolution |
| `OPENAI_API_KEY` | API key OpenAI |
| `LLM_MODEL` | Model yang dipakai (`gpt-4o-mini` / `gpt-4o`) |
| `ADMIN_API_KEY` | Secret key untuk admin API |
| `ESCALATION_PHONE` | Nomor HP manager untuk eskalasi Big Order |
| `KASIR_REMINDER_INTERVAL_MS` | Interval reminder kasir (default: 60000 = 1 menit) |
| `KASIR_MAX_REMINDERS` | Maks reminder sebelum eskalasi (default: 10) |

---

## 🗺 Roadmap

- [x] Phase 1 MVP — Core chatbot (reservasi, order, big order) + kasir notification
- [ ] Phase 2 — Menu catalog, payment link, promo system, order tracking
- [ ] Phase 3 — Analytics dashboard, loyalty program, Instagram DM

---

## 📞 Contact

**Waroeng AI Team** — Internal use only.
