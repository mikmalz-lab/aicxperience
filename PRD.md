# 📋 Product Requirements Document (PRD)
## AI Integration — Customer Experience
### Waroeng Steak & Shake

---

| Field             | Detail                                                       |
|-------------------|--------------------------------------------------------------|
| **Product Name**  | Waroeng AI Assistant (WhatsApp AI Chatbot)                   |
| **Version**       | 1.0                                                          |
| **Author**        | AI CX Team                                                   |
| **Date**          | 14 April 2026                                                |
| **Status**        | Draft                                                        |
| **Stakeholders**  | Management Waroeng Steak & Shake, Tim IT, Tim Operasional Outlet |

---

## 1. Executive Summary

Waroeng Steak & Shake ingin mengintegrasikan **AI Chatbot berbasis WhatsApp** untuk meningkatkan customer experience dan mempermudah konsumen dalam mengakses layanan pembelian. Chatbot ini akan menjadi **concierge digital** yang mengarahkan konsumen ke layanan yang tepat: **Reservasi**, **Pesanan Online**, dan **Big Order** — semuanya melalui satu nomor WhatsApp official.

---

## 2. Problem Statement

| Masalah Saat Ini | Dampak |
|---|---|
| Konsumen harus mencari-cari nomor outlet sendiri | Pengalaman yang membingungkan, potensi kehilangan pelanggan |
| Proses reservasi manual via telepon/DM | Lambat, tidak terstruktur, rawan human error |
| Pesanan online tidak terpusat | Konsumen harus buka banyak platform |
| Big order (catering/event) prosesnya panjang | Membutuhkan banyak bolak-balik komunikasi |
| Tidak ada single point of contact | Brand experience tidak konsisten antar outlet |

---

## 3. Goals & Objectives

### 3.1 Sales Goals (Primary)
- **Reservasi** — Memudahkan konsumen melakukan reservasi meja di outlet terdekat
- **Pesanan Online** — Memudahkan konsumen memesan makanan secara online
- **Big Order** — Menangani pesanan dalam jumlah besar (catering, event, corporate)

### 3.2 Business Objectives
| Objective | KPI Target |
|---|---|
| Meningkatkan conversion rate reservasi | +30% dalam 3 bulan |
| Mengurangi waktu response ke konsumen | < 5 detik (AI), < 2 menit (human handoff) |
| Meningkatkan pesanan online | +25% dalam 6 bulan |
| Mengurangi beban kerja CS manual | -50% inquiry yang di-handle manual |
| Meningkatkan customer satisfaction | NPS Score ≥ 8.0 |

### 3.3 User Objectives
- Mempermudah konsumen dalam mengakses layanan pembelian
- Satu nomor untuk semua kebutuhan
- Pengalaman yang cepat, mudah, dan personal

---

## 4. Target Users

### 4.1 Persona Utama

| Persona | Deskripsi | Kebutuhan |
|---|---|---|
| **Keluarga Indonesia** | Keluarga yang ingin makan bersama di outlet | Reservasi meja, info menu, info promo |
| **Pekerja Kantoran** | Ingin pesan makan siang tanpa antri | Pesanan online, delivery/pickup |
| **Event Organizer** | Butuh catering untuk acara | Big order, negosiasi harga, custom menu |
| **Mahasiswa/Anak Muda** | Budget-conscious, tech-savvy | Pesanan online, info promo, pembayaran digital |

---

## 5. User Flow (Alur)

### 5.1 Flow Utama

```
Konsumen menghubungi nomor WA Official
        │
        ▼
┌─────────────────────────────────┐
│  AI menyapa & menanyakan tujuan │
│  (Greeting + Intent Detection)  │
└─────────────────────────────────┘
        │
        ├──► [RESERVASI]
        │       │
        │       ▼
        │    AI tanya: outlet mana, tanggal, jumlah orang
        │       │
        │       ▼
        │    AI arahkan ke kontak outlet yang dipilih
        │       │
        │       ▼
        │    Outlet konfirmasi reservasi
        │
        ├──► [PESANAN ONLINE]
        │       │
        │       ▼
        │    AI kirimkan link menu/order langsung
        │       │
        │       ▼
        │    Konsumen pilih menu & checkout
        │       │
        │       ▼
        │    Notifikasi masuk ke outlet (WA kasir berdering)
        │
        └──► [BIG ORDER]
                │
                ▼
             AI tanya: jenis acara, jumlah porsi, tanggal
                │
                ▼
             AI arahkan ke tim Big Order / Account Manager
                │
                ▼
             Follow-up oleh tim secara manual
```

### 5.2 Mekanisme Notifikasi Outlet

- Setiap outlet memiliki **nomor kasir** yang dibuatkan **WA official**
- Ketika ada pesanan masuk, **handphone kasir akan berdering** sampai pesanan diterima/dikonfirmasi oleh outlet
- Sistem memastikan **zero missed orders**

---

## 6. Feature Requirements

### 6.1 Must Have (MVP / Phase 1)

| ID | Feature | Deskripsi | Priority |
|---|---|---|---|
| F-01 | **AI Greeting & Intent Detection** | AI menyapa konsumen dan mendeteksi tujuan (reservasi/order/big order) | P0 |
| F-02 | **Reservasi Flow** | Mengumpulkan info (outlet, tanggal, jam, jumlah orang) lalu handoff ke outlet | P0 |
| F-03 | **Pesanan Online Flow** | Mengirimkan link order sesuai outlet terdekat | P0 |
| F-04 | **Big Order Flow** | Mengumpulkan requirement & handoff ke tim Big Order | P0 |
| F-05 | **Outlet Directory** | Database outlet (nama, alamat, nomor kontak, jam operasional) | P0 |
| F-06 | **WhatsApp Kasir Notification** | Push notification ke WA kasir, berdering sampai dikonfirmasi | P0 |
| F-07 | **Multi-Outlet Routing** | Mengarahkan konsumen ke outlet yang tepat berdasarkan lokasi/preferensi | P0 |

### 6.2 Should Have (Phase 2)

| ID | Feature | Deskripsi | Priority |
|---|---|---|---|
| F-08 | **Menu Catalog** | Menampilkan menu lengkap dengan harga via WhatsApp catalog/carousel | P1 |
| F-09 | **Promo & Diskon Info** | AI memberitahu promo yang sedang berlaku | P1 |
| F-10 | **Order Tracking** | Konsumen bisa cek status pesanan | P1 |
| F-11 | **Payment Integration** | Pembayaran langsung via link (QRIS, VA, e-wallet) | P1 |
| F-12 | **Customer Feedback** | Otomatis minta review setelah kunjungan/order | P1 |
| F-13 | **Bahasa Detection** | Support bahasa Indonesia & Inggris | P1 |

### 6.3 Nice to Have (Phase 3)

| ID | Feature | Deskripsi | Priority |
|---|---|---|---|
| F-14 | **Loyalty Program** | Integrasi poin & reward | P2 |
| F-15 | **AI Menu Recommendation** | Rekomendasi menu berdasarkan preferensi/histori | P2 |
| F-16 | **Voice Message Support** | AI bisa memahami voice note dari konsumen | P2 |
| F-17 | **Analytics Dashboard** | Dashboard untuk monitoring performa chatbot & sales | P2 |
| F-18 | **Multi-channel** | Ekspansi ke Instagram DM, Telegram | P2 |

---

## 7. Non-Functional Requirements

| Requirement | Detail |
|---|---|
| **Availability** | 99.9% uptime (24/7 operation) |
| **Response Time** | AI reply < 3 detik |
| **Scalability** | Support 100+ outlet simultan |
| **Security** | End-to-end encryption (via WhatsApp), data konsumen terproteksi |
| **Compliance** | Sesuai regulasi privasi data Indonesia (UU PDP) |
| **Language** | Bahasa Indonesia (primary), bahasa informal/slang support |
| **Concurrent Users** | Minimal 1.000 percakapan simultan |

---

## 8. Success Metrics

| Metric | Target | Cara Ukur |
|---|---|---|
| Response Time | < 3 detik | System monitoring |
| Intent Detection Accuracy | > 90% | Sampling & review |
| Reservation Conversion Rate | > 60% dari inquiry | Tracking completion |
| Customer Satisfaction (CSAT) | ≥ 4.5/5 | Post-interaction survey |
| Order Completion Rate | > 70% | Funnel analysis |
| Human Escalation Rate | < 20% | Chatbot analytics |
| Daily Active Conversations | 500+ dalam 3 bulan | System analytics |

---

## 9. Constraints & Assumptions

### Constraints
- Harus menggunakan **WhatsApp Business API** (bukan WA biasa)
- Setiap outlet harus punya device dedicated untuk menerima notifikasi
- Budget bulanan untuk WhatsApp API & AI service perlu dianggarkan
- Tergantung pada kualitas internet di setiap outlet

### Assumptions
- Setiap outlet bersedia menyediakan device & nomor untuk WA kasir
- Tim outlet sudah terlatih untuk respond notifikasi dengan cepat
- Konsumen Waroeng sudah familiar dengan WhatsApp
- Menu & harga tersedia dalam format digital

---

## 10. Risks & Mitigations

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| AI salah mendeteksi intent | Medium | Medium | Fallback ke menu pilihan manual + human escalation |
| Outlet lambat respond notifikasi | High | Medium | Sistem reminder berulang + SLA monitoring |
| WhatsApp API downtime | High | Low | Fallback ke nomor telepon outlet |
| Konsumen frustasi dengan bot | Medium | Medium | Opsi "bicara dengan manusia" selalu tersedia |
| Data breach | High | Low | Encryption + compliance audit berkala |

---

## 11. Timeline Overview

| Phase | Durasi | Deliverable |
|---|---|---|
| **Phase 0** — Discovery & Setup | 2 minggu | API setup, outlet data collection, architecture design |
| **Phase 1** — MVP | 6 minggu | Core AI chatbot (reservasi, order, big order) + notifikasi kasir |
| **Phase 2** — Enhancement | 4 minggu | Menu catalog, payment, promo, tracking |
| **Phase 3** — Scale & Optimize | Ongoing | Analytics, loyalty, multi-channel, AI improvement |

---


