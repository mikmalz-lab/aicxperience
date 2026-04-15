# 🔧 Technical Implementation Plan
## AI Integration — Customer Experience
### Waroeng Steak & Shake

---

## 1. System Architecture Overview

```
                    ┌─────────────────────────┐
                    │     KONSUMEN (User)      │
                    │    WhatsApp Mobile App    │
                    └───────────┬──────────────┘
                                │
                                ▼
                    ┌───────────────────────────┐
                    │   WhatsApp Cloud API      │
                    │   (Meta Business Suite)   │
                    └───────────┬───────────────┘
                                │ Webhook
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│                        BACKEND SERVER                             │
│                                                                   │
│  ┌─────────────┐  ┌─────────────────┐  ┌──────────────────────┐  │
│  │  Webhook     │  │  Conversation   │  │  Notification        │  │
│  │  Handler     │──│  Engine (AI)    │──│  Service             │  │
│  └─────────────┘  └────────┬────────┘  └──────────┬───────────┘  │
│                            │                       │              │
│  ┌─────────────┐  ┌───────▼─────────┐  ┌──────────▼───────────┐  │
│  │  Outlet     │  │  LLM Service    │  │  WhatsApp Sender     │  │
│  │  Router     │  │  (OpenAI/       │  │  (to Kasir devices)  │  │
│  │             │  │   Gemini)       │  │                      │  │
│  └──────┬──────┘  └─────────────────┘  └──────────────────────┘  │
│         │                                                         │
└─────────┼─────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────┐
│                    DATA LAYER                            │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │  PostgreSQL  │  │    Redis     │  │  Object Store │  │
│  │  (Main DB)   │  │  (Session &  │  │  (Menu Assets)│  │
│  │              │  │   Cache)     │  │               │  │
│  └──────────────┘  └──────────────┘  └───────────────┘  │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Tech Stack

| Layer | Technology | Justification |
|---|---|---|
| **Runtime** | Node.js 20 LTS | Async event-driven, ideal untuk chat apps |
| **Framework** | Express.js / Fastify | Lightweight, cepat, well-documented |
| **Language** | TypeScript | Type safety, better maintainability |
| **AI/LLM** | OpenAI GPT-4o / Google Gemini 2.0 | Best-in-class NLU untuk Bahasa Indonesia |
| **WhatsApp API** | Meta WhatsApp Cloud API | Official API, reliable, scalable |
| **Database** | PostgreSQL 16 | Relational data, JSONB support |
| **Cache/Session** | Redis 7 | Fast session storage, conversation state |
| **Queue** | BullMQ (Redis-based) | Job queue untuk notifikasi & retry |
| **ORM** | Prisma / Drizzle | Type-safe database queries |
| **Deployment** | Docker + Docker Compose | Consistent environments |
| **Hosting** | VPS (DigitalOcean/AWS Lightsail) | Cost-effective, dedicated resources |
| **Monitoring** | Prometheus + Grafana | System & business metrics |
| **Logging** | Pino + Loki | Structured logging |

---

## 3. Database Schema

### 3.1 Core Tables

```sql
-- ============================================
-- OUTLETS
-- ============================================
CREATE TABLE outlets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,          -- "Waroeng SS Jogja Kaliurang"
    code            VARCHAR(20) UNIQUE NOT NULL,     -- "WSS-JOG-001"
    address         TEXT NOT NULL,
    city            VARCHAR(100) NOT NULL,
    province        VARCHAR(100) NOT NULL,
    latitude        DECIMAL(10, 8),
    longitude       DECIMAL(11, 8),
    phone           VARCHAR(20),
    wa_kasir_number VARCHAR(20) NOT NULL,            -- Nomor WA kasir outlet
    wa_kasir_jid    VARCHAR(50),                     -- WhatsApp JID for API
    operating_hours JSONB NOT NULL DEFAULT '{}',     -- {"mon": {"open": "10:00", "close": "22:00"}, ...}
    is_active       BOOLEAN DEFAULT true,
    max_capacity    INTEGER DEFAULT 100,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- CONVERSATIONS
-- ============================================
CREATE TABLE conversations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wa_phone_number VARCHAR(20) NOT NULL,            -- Nomor konsumen
    wa_name         VARCHAR(255),                     -- Nama profil WA konsumen
    status          VARCHAR(20) DEFAULT 'active',    -- active, completed, escalated
    intent          VARCHAR(50),                      -- reservation, online_order, big_order, general
    outlet_id       UUID REFERENCES outlets(id),
    metadata        JSONB DEFAULT '{}',
    started_at      TIMESTAMPTZ DEFAULT NOW(),
    ended_at        TIMESTAMPTZ,
    last_message_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- MESSAGES (Conversation History)
-- ============================================
CREATE TABLE messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    role            VARCHAR(10) NOT NULL,             -- 'user', 'assistant', 'system'
    content         TEXT NOT NULL,
    wa_message_id   VARCHAR(100),                     -- WhatsApp message ID
    message_type    VARCHAR(20) DEFAULT 'text',       -- text, image, location, interactive
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- RESERVATIONS
-- ============================================
CREATE TABLE reservations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES conversations(id),
    outlet_id       UUID REFERENCES outlets(id) NOT NULL,
    customer_phone  VARCHAR(20) NOT NULL,
    customer_name   VARCHAR(255),
    date            DATE NOT NULL,
    time            TIME NOT NULL,
    party_size      INTEGER NOT NULL,
    special_request TEXT,
    status          VARCHAR(20) DEFAULT 'pending',   -- pending, confirmed, cancelled, completed
    confirmed_by    VARCHAR(255),                     -- Nama staff yang konfirmasi
    confirmed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- ONLINE ORDERS
-- ============================================
CREATE TABLE online_orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES conversations(id),
    outlet_id       UUID REFERENCES outlets(id) NOT NULL,
    customer_phone  VARCHAR(20) NOT NULL,
    customer_name   VARCHAR(255),
    order_link      TEXT,                              -- Link ke halaman order
    order_type      VARCHAR(20) DEFAULT 'delivery',   -- delivery, pickup
    status          VARCHAR(20) DEFAULT 'pending',    -- pending, accepted, preparing, ready, delivered
    total_amount    DECIMAL(12,2),
    accepted_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- BIG ORDERS
-- ============================================
CREATE TABLE big_orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES conversations(id),
    customer_phone  VARCHAR(20) NOT NULL,
    customer_name   VARCHAR(255),
    event_type      VARCHAR(100),                     -- wedding, corporate, birthday, etc.
    event_date      DATE,
    estimated_pax   INTEGER,
    budget_range    VARCHAR(50),                       -- "5-10 juta", "10-20 juta"
    special_request TEXT,
    assigned_to     VARCHAR(255),                      -- Account Manager
    status          VARCHAR(20) DEFAULT 'inquiry',   -- inquiry, quoted, confirmed, completed
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- NOTIFICATION LOG
-- ============================================
CREATE TABLE notification_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type     VARCHAR(20) NOT NULL,             -- 'kasir', 'manager', 'customer'
    target_phone    VARCHAR(20) NOT NULL,
    reference_type  VARCHAR(30) NOT NULL,             -- 'reservation', 'online_order', 'big_order'
    reference_id    UUID NOT NULL,
    message_content TEXT NOT NULL,
    status          VARCHAR(20) DEFAULT 'sent',       -- sent, delivered, read, failed
    retry_count     INTEGER DEFAULT 0,
    wa_message_id   VARCHAR(100),
    sent_at         TIMESTAMPTZ DEFAULT NOW(),
    delivered_at    TIMESTAMPTZ,
    read_at         TIMESTAMPTZ
);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX idx_conversations_phone ON conversations(wa_phone_number);
CREATE INDEX idx_conversations_status ON conversations(status);
CREATE INDEX idx_messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX idx_reservations_outlet_date ON reservations(outlet_id, date);
CREATE INDEX idx_reservations_status ON reservations(status);
CREATE INDEX idx_online_orders_outlet ON online_orders(outlet_id, status);
CREATE INDEX idx_notification_logs_reference ON notification_logs(reference_type, reference_id);
```

---

## 4. API Endpoints

### 4.1 WhatsApp Webhook

```
GET  /webhook                    → Webhook verification (Meta challenge)
POST /webhook                    → Receive incoming messages
```

### 4.2 Internal Admin API

```
# Outlet Management
GET    /api/outlets               → List all outlets
POST   /api/outlets               → Create outlet
PUT    /api/outlets/:id           → Update outlet
DELETE /api/outlets/:id           → Deactivate outlet

# Reservations
GET    /api/reservations          → List reservations (filter by outlet, date, status)
PUT    /api/reservations/:id      → Update reservation status (confirm/cancel)

# Orders
GET    /api/orders                → List online orders
PUT    /api/orders/:id            → Update order status

# Big Orders
GET    /api/big-orders            → List big order inquiries
PUT    /api/big-orders/:id        → Update big order / assign manager

# Analytics
GET    /api/analytics/overview    → Dashboard metrics
GET    /api/analytics/conversations → Conversation analytics
GET    /api/analytics/sales       → Sales analytics by outlet

# Conversations
GET    /api/conversations         → List conversations
GET    /api/conversations/:id     → Get conversation detail with messages
POST   /api/conversations/:id/takeover → Human takeover
```

---

## 5. AI Conversation Engine

### 5.1 Architecture

```typescript
// Core conversation flow
interface ConversationEngine {
  // Process incoming message
  processMessage(phone: string, message: string, messageType: string): Promise<AIResponse>;
  
  // Get or create conversation session
  getSession(phone: string): Promise<ConversationSession>;
  
  // Detect intent from message
  detectIntent(message: string, context: ConversationContext): Promise<Intent>;
  
  // Generate AI response
  generateResponse(intent: Intent, session: ConversationSession): Promise<string>;
  
  // Execute action (create reservation, send link, etc.)
  executeAction(intent: Intent, slots: SlotData): Promise<ActionResult>;
}
```

### 5.2 Intent Detection

| Intent | Trigger Examples | Required Slots |
|---|---|---|
| `reservation` | "mau reservasi", "booking meja", "pesan tempat" | outlet, date, time, party_size |
| `online_order` | "mau pesan makan", "order delivery", "beli online" | outlet (optional) |
| `big_order` | "pesan banyak", "catering", "order 100 porsi" | event_type, pax, date |
| `menu_info` | "menu apa aja", "harga berapa", "ada promo?" | — |
| `outlet_info` | "outlet terdekat", "jam buka", "alamat" | location (optional) |
| `complaint` | "komplain", "kecewa", "makanan dingin" | — (escalate immediately) |
| `human_request` | "bicara dengan CS", "mau ngomong orang" | — (escalate) |
| `greeting` | "halo", "hi", "selamat siang" | — |

### 5.3 System Prompt Design

```typescript
const SYSTEM_PROMPT = `
Kamu adalah Asisten AI untuk Waroeng Steak & Shake, restoran steak favorit keluarga Indonesia.

IDENTITAS:
- Nama: "Asisten Waroeng"
- Gaya bahasa: Ramah, hangat, sopan, menggunakan Bahasa Indonesia casual tapi tetap profesional
- Sapa konsumen dengan "Kak" 
- Gunakan emoji secukupnya 😊🥩

TUGAS UTAMA:
1. RESERVASI - Bantu konsumen booking meja di outlet
2. PESANAN ONLINE - Kirimkan link order ke konsumen
3. BIG ORDER - Kumpulkan informasi untuk pesanan besar

ATURAN:
- Selalu tanyakan kebutuhan konsumen di awal
- Jika intent tidak jelas, berikan pilihan menu (Reservasi / Pesan Online / Big Order)
- Jangan pernah memberikan informasi yang tidak kamu ketahui
- Jika konsumen frustasi atau minta bicara manusia, segera escalate
- Kumpulkan informasi secara natural dalam percakapan, jangan seperti mengisi form

OUTLET DATA:
{outlet_data_injection}

PROMO AKTIF:
{active_promo_injection}
`;
```

### 5.4 Slot Filling Strategy

```typescript
// Slot filling untuk Reservasi
interface ReservationSlots {
  outlet: string | null;       // Wajib - outlet pilihan
  date: string | null;         // Wajib - tanggal reservasi
  time: string | null;         // Wajib - jam reservasi
  partySize: number | null;    // Wajib - jumlah orang
  specialRequest: string | null; // Opsional
  customerName: string | null;  // Wajib - nama konsumen
}

// AI akan secara natural mengumpulkan slots dalam percakapan
// Contoh flow:
// User: "Mau reservasi dong"
// AI: "Baik Kak! 😊 Mau reservasi di outlet mana ya? Boleh kirim lokasi atau sebut nama kotanya"
// User: "Di Jogja yang deket UGM"
// AI: "Oke, Waroeng SS Kaliurang ya Kak! Buat tanggal berapa dan jam berapa?"
// User: "Besok sore jam 6"
// AI: "Siap! Untuk berapa orang Kak?"
// User: "5 orang"
// AI: "Baik Kak! Saya buatkan reservasi ya:
//       📍 Waroeng SS Kaliurang
//       📅 15 April 2026
//       🕕 18:00
//       👥 5 orang
//       Atas nama siapa Kak?"
```

---

## 6. WhatsApp Integration Detail

### 6.1 Setup Requirements

```yaml
WhatsApp Business API Setup:
  1. Meta Business Suite Account (verified business)
  2. WhatsApp Business API application
  3. Phone number dedicated untuk nomor official
  4. Webhook URL (HTTPS with valid SSL)
  5. Access Token (permanent)
  6. WhatsApp Business Account ID (WABA ID)
  
Nomor yang dibutuhkan:
  - 1x Nomor Official (untuk konsumen chat)
  - Nx Nomor Kasir per outlet (untuk terima notifikasi)
```

### 6.2 Message Handling

```typescript
// Webhook handler
app.post('/webhook', async (req, res) => {
  const { entry } = req.body;
  
  for (const e of entry) {
    for (const change of e.changes) {
      if (change.field === 'messages') {
        const message = change.value.messages?.[0];
        if (!message) continue;
        
        const from = message.from;          // Nomor pengirim
        const text = message.text?.body;     // Isi pesan
        const type = message.type;           // text, image, location, interactive
        
        // Process message async (respond 200 immediately)
        processIncomingMessage(from, text, type, message);
      }
    }
  }
  
  res.sendStatus(200); // Must respond 200 quickly
});
```

### 6.3 Kasir Notification System

```typescript
// Notification service dengan persistent ringing
class KasirNotificationService {
  
  // Kirim notifikasi ke kasir outlet
  async notifyKasir(outletId: string, orderData: OrderNotification) {
    const outlet = await db.outlet.findById(outletId);
    
    // Compose notification message
    const message = this.composeNotification(orderData);
    
    // Send via WhatsApp
    await this.sendWhatsAppMessage(outlet.wa_kasir_number, message);
    
    // Schedule follow-up reminders (berdering sampai dikonfirmasi)
    await this.scheduleReminders(outlet, orderData);
  }
  
  // Reminder system - terus kirim sampai dikonfirmasi
  async scheduleReminders(outlet: Outlet, orderData: OrderNotification) {
    const job = await notificationQueue.add('kasir-reminder', {
      outletId: outlet.id,
      orderId: orderData.id,
      orderType: orderData.type,
      kasirPhone: outlet.wa_kasir_number,
      attempt: 1
    }, {
      delay: 60_000,         // Reminder pertama setelah 1 menit
      attempts: 10,           // Maksimal 10x reminder
      backoff: {
        type: 'fixed',
        delay: 60_000         // Setiap 1 menit
      }
    });
  }
  
  // Worker: Process reminder queue
  async processReminder(job: Job) {
    const { orderId, orderType, kasirPhone, attempt } = job.data;
    
    // Cek apakah order sudah dikonfirmasi
    const order = await this.getOrder(orderType, orderId);
    if (order.status !== 'pending') {
      return; // Sudah dikonfirmasi, stop reminder
    }
    
    // Kirim reminder
    const reminderMsg = `⚠️ REMINDER #${attempt}\n\n` +
      `Pesanan belum dikonfirmasi!\n` +
      `Segera konfirmasi dengan reply "OK" atau "TERIMA"\n\n` +
      `Detail: ${this.formatOrderSummary(order)}`;
    
    await this.sendWhatsAppMessage(kasirPhone, reminderMsg);
    
    // Jika sudah 5x tidak respond, escalate ke manager
    if (attempt >= 5) {
      await this.escalateToManager(order);
    }
  }
  
  // Kasir bisa reply "OK" / "TERIMA" untuk konfirmasi
  async handleKasirReply(kasirPhone: string, message: string) {
    const confirmKeywords = ['ok', 'terima', 'siap', 'konfirmasi', 'acc'];
    const isConfirm = confirmKeywords.some(k => 
      message.toLowerCase().includes(k)
    );
    
    if (isConfirm) {
      const pendingOrder = await this.getPendingOrderForKasir(kasirPhone);
      if (pendingOrder) {
        await this.confirmOrder(pendingOrder);
        await this.notifyCustomer(pendingOrder, 'confirmed');
      }
    }
  }
}
```

---

## 7. Project Structure

```
waroeng-ai-assistant/
├── docker-compose.yml
├── Dockerfile
├── package.json
├── tsconfig.json
├── .env.example
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── index.ts                          # Entry point
│   ├── config/
│   │   ├── env.ts                        # Environment configuration
│   │   ├── database.ts                   # Database connection
│   │   └── redis.ts                      # Redis connection
│   ├── api/
│   │   ├── routes/
│   │   │   ├── webhook.routes.ts         # WhatsApp webhook
│   │   │   ├── outlet.routes.ts          # Outlet CRUD
│   │   │   ├── reservation.routes.ts     # Reservation management
│   │   │   ├── order.routes.ts           # Order management
│   │   │   ├── bigorder.routes.ts        # Big order management
│   │   │   └── analytics.routes.ts       # Analytics endpoints
│   │   ├── middlewares/
│   │   │   ├── auth.middleware.ts         # API authentication
│   │   │   ├── webhook-verify.middleware.ts # WA webhook verification
│   │   │   └── rate-limiter.middleware.ts
│   │   └── controllers/
│   │       ├── webhook.controller.ts
│   │       ├── outlet.controller.ts
│   │       ├── reservation.controller.ts
│   │       ├── order.controller.ts
│   │       └── analytics.controller.ts
│   ├── services/
│   │   ├── conversation.service.ts       # Main conversation engine
│   │   ├── ai.service.ts                 # LLM integration (OpenAI/Gemini)
│   │   ├── intent.service.ts             # Intent detection & slot filling
│   │   ├── whatsapp.service.ts           # WhatsApp API wrapper
│   │   ├── notification.service.ts       # Kasir notification system
│   │   ├── outlet.service.ts             # Outlet data & routing
│   │   ├── reservation.service.ts        # Reservation business logic
│   │   ├── order.service.ts              # Online order logic
│   │   └── bigorder.service.ts           # Big order logic
│   ├── queues/
│   │   ├── notification.queue.ts         # BullMQ notification queue
│   │   └── workers/
│   │       └── notification.worker.ts    # Queue worker
│   ├── utils/
│   │   ├── logger.ts                     # Pino logger setup
│   │   ├── date.utils.ts                 # Date/time helpers (Indonesian locale)
│   │   └── phone.utils.ts               # Phone number formatting
│   └── types/
│       ├── whatsapp.types.ts             # WA API type definitions
│       ├── conversation.types.ts         # Conversation & intent types
│       └── common.types.ts
├── tests/
│   ├── unit/
│   │   ├── intent.service.test.ts
│   │   ├── conversation.service.test.ts
│   │   └── notification.service.test.ts
│   └── integration/
│       ├── webhook.test.ts
│       └── reservation-flow.test.ts
└── docs/
    ├── api-spec.yaml                     # OpenAPI spec
    └── deployment.md
```

---

## 8. Environment Configuration

```env
# .env.example

# ==========================================
# SERVER
# ==========================================
PORT=3000
NODE_ENV=production
API_SECRET_KEY=your-admin-api-key

# ==========================================
# DATABASE
# ==========================================
DATABASE_URL=postgresql://user:password@localhost:5432/waroeng_ai
REDIS_URL=redis://localhost:6379

# ==========================================
# WHATSAPP CLOUD API
# ==========================================
WA_PHONE_NUMBER_ID=your-phone-number-id
WA_BUSINESS_ACCOUNT_ID=your-waba-id
WA_ACCESS_TOKEN=your-permanent-access-token
WA_VERIFY_TOKEN=your-webhook-verify-token
WA_API_VERSION=v19.0

# ==========================================
# AI / LLM
# ==========================================
OPENAI_API_KEY=sk-your-openai-key
# atau
GEMINI_API_KEY=your-gemini-key
LLM_MODEL=gpt-4o
LLM_MAX_TOKENS=1000
LLM_TEMPERATURE=0.7

# ==========================================
# NOTIFICATION
# ==========================================
KASIR_REMINDER_INTERVAL_MS=60000
KASIR_MAX_REMINDERS=10
ESCALATION_PHONE=+628xxxxxxxxxx
```

---

## 9. Deployment Architecture

```yaml
# docker-compose.yml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    env_file:
      - .env
    depends_on:
      - postgres
      - redis
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  postgres:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
    environment:
      POSTGRES_DB: waroeng_ai
      POSTGRES_USER: waroeng
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "5432:5432"
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redisdata:/data
    ports:
      - "6379:6379"
    restart: unless-stopped
    command: redis-server --appendonly yes

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d
      - ./certbot/conf:/etc/letsencrypt
    depends_on:
      - app
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
```

---

## 10. Security Considerations

| Area | Implementation |
|---|---|
| **Webhook Verification** | Validate `X-Hub-Signature-256` header on every webhook call |
| **API Authentication** | Bearer token for admin API endpoints |
| **Rate Limiting** | Max 100 requests/minute per IP for admin API |
| **Data Encryption** | TLS 1.3 for all connections, DB encryption at rest |
| **PII Protection** | Phone numbers masked in logs, GDPR-compliant data retention |
| **Input Sanitization** | Sanitize all user inputs before LLM processing |
| **Secret Management** | Environment variables, never hardcode secrets |
| **WhatsApp Compliance** | Follow Meta's policies — no spam, opt-in messaging only |

---

## 11. Development Phases & Task Breakdown

### Phase 0 — Discovery & Setup (2 Minggu)

| Week | Task | Owner | Status |
|---|---|---|---|
| W1 | Setup Meta Business Suite & WA Business API | DevOps | ⬜ |
| W1 | Collect outlet data (nama, alamat, nomor kasir) | Operations | ⬜ |
| W1 | Setup development environment (Docker, DB, Redis) | Backend | ⬜ |
| W1 | Design database schema & create migrations | Backend | ⬜ |
| W2 | Setup CI/CD pipeline | DevOps | ⬜ |
| W2 | Configure WhatsApp webhook & verify | Backend | ⬜ |
| W2 | Create project boilerplate & folder structure | Backend | ⬜ |
| W2 | Seed outlet data into database | Backend | ⬜ |

### Phase 1 — MVP (6 Minggu)

| Week | Task | Owner | Status |
|---|---|---|---|
| W3 | Implement webhook handler (receive & respond) | Backend | ⬜ |
| W3 | Implement WhatsApp message sender service | Backend | ⬜ |
| W3 | Setup LLM integration (OpenAI/Gemini) | AI | ⬜ |
| W4 | Build conversation engine & session management | AI | ⬜ |
| W4 | Implement intent detection | AI | ⬜ |
| W4 | Implement greeting flow | AI | ⬜ |
| W5 | Implement **Reservasi flow** (slot filling → outlet handoff) | Backend + AI | ⬜ |
| W5 | Implement outlet routing (location-based) | Backend | ⬜ |
| W6 | Implement **Pesanan Online flow** (link generation) | Backend + AI | ⬜ |
| W6 | Implement **Big Order flow** (info collection → escalation) | Backend + AI | ⬜ |
| W7 | Build **Kasir notification system** with reminder queue | Backend | ⬜ |
| W7 | Implement kasir reply handling (confirm/reject) | Backend | ⬜ |
| W8 | Integration testing all 3 flows end-to-end | QA | ⬜ |
| W8 | UAT with 3 pilot outlets | QA + Ops | ⬜ |
| W8 | Bug fixes & performance tuning | Backend | ⬜ |

### Phase 2 — Enhancement (4 Minggu)

| Week | Task | Owner | Status |
|---|---|---|---|
| W9 | Build admin API (outlet CRUD, order management) | Backend | ⬜ |
| W9 | Add menu catalog support (WhatsApp catalog) | Backend | ⬜ |
| W10 | Payment link integration (Midtrans/Xendit) | Backend | ⬜ |
| W10 | Promo system & dynamic promo injection to AI | Backend | ⬜ |
| W11 | Order tracking for consumers | Backend | ⬜ |
| W11 | Customer feedback collection (post-visit) | Backend | ⬜ |
| W12 | Analytics dashboard (Grafana or custom) | Frontend | ⬜ |
| W12 | Performance optimization & load testing | DevOps | ⬜ |

### Phase 3 — Scale (Ongoing)

| Task | Owner | Status |
|---|---|---|
| AI model fine-tuning with real conversation data | AI | ⬜ |
| Loyalty program integration | Backend | ⬜ |
| Multi-language support | AI | ⬜ |
| Voice message transcription | AI | ⬜ |
| Expand to all outlets nationwide | Ops | ⬜ |
| Instagram DM & Telegram expansion | Backend | ⬜ |

---



## 14. Monitoring & Observability

```yaml
Metrics to Track:
  System:
    - API response time (p50, p95, p99)
    - Error rate (4xx, 5xx)
    - Queue depth & processing time
    - Database connection pool usage
    - Memory & CPU usage

  Business:
    - Total conversations/day
    - Intent detection accuracy
    - Reservation conversion rate
    - Average response time
    - Human escalation rate
    - Kasir notification → confirmation time
    - Customer satisfaction scores

  Alerts:
    - API error rate > 5%
    - Response time > 5 seconds
    - Queue backlog > 100 jobs
    - Kasir notification not confirmed > 5 minutes
    - Service downtime
```

---

## 15. Rollout Strategy

```
Phase 1 Rollout:
  Week 1-2: Internal testing (tim IT & operations)
  Week 3:   3 pilot outlets (high-traffic, tech-savvy staff)
  Week 4:   10 outlets (expand to major cities)
  Week 5-6: 50 outlets
  Week 7+:  All outlets nationwide

Rollback Plan:
  - Feature flags untuk setiap flow (reservasi, order, big order)
  - Instant rollback via config change (no redeploy)
  - Fallback: redirect semua chat ke nomor CS manual
```

---
