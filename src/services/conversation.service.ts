import { v4 as uuidv4 } from 'uuid';
import { SessionStore } from '../config/redis';
import { query } from '../config/database';
import { generateAIResponse, detectIntentFromKeywords, extractSlotsFromConversation } from './ai.service';
import { whatsappService } from './whatsapp.service';
import { outletService } from './outlet.service';
import { reservationService } from './reservation.service';
import { orderService } from './order.service';
import { bigOrderService } from './bigorder.service';
import { notificationService } from './notification.service';
import { logger } from '../utils/logger';
import { maskPhone } from '../utils/phone.utils';
import { parseIndonesianDate, parseIndonesianTime, formatDateID } from '../utils/date.utils';
import { extractLocationFromText } from '../types/whatsapp.types';
import {
  ConversationSession, ConversationStage, IntentType,
  ReservationSlots, OrderSlots, BigOrderSlots,
} from '../types';

const SESSION_TTL = 3600; // 1 hour

// ============================================
// SESSION MANAGEMENT
// ============================================
async function getSession(phone: string): Promise<ConversationSession | null> {
  const raw = await SessionStore.get(phone);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function saveSession(session: ConversationSession): Promise<void> {
  session.lastActivity = Date.now();
  await SessionStore.set(session.phone, JSON.stringify(session), SESSION_TTL);
}

async function clearSession(phone: string): Promise<void> {
  await SessionStore.del(phone);
}

async function createSession(phone: string, name?: string): Promise<ConversationSession> {
  // Create DB conversation record
  const res = await query(
    `INSERT INTO conversations (wa_phone_number, wa_name, status) VALUES ($1, $2, 'active') RETURNING id`,
    [phone, name ?? null]
  );
  const conversationId = res.rows[0].id;

  const session: ConversationSession = {
    conversationId,
    phone,
    name,
    stage: 'greeting',
    slots: {},
    messageHistory: [],
    lastActivity: Date.now(),
  };

  await saveSession(session);
  return session;
}

// ============================================
// SAVE MESSAGE TO DB
// ============================================
async function persistMessage(
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  waMessageId?: string
): Promise<void> {
  await query(
    `INSERT INTO messages (conversation_id, role, content, wa_message_id) VALUES ($1, $2, $3, $4)`,
    [conversationId, role, content, waMessageId ?? null]
  );
  await query(
    `UPDATE conversations SET last_message_at = NOW() WHERE id = $1`,
    [conversationId]
  );
}

// ============================================
// MAIN MESSAGE PROCESSOR
// ============================================
export async function processIncomingMessage(
  phone: string,
  text: string,
  name?: string,
  waMessageId?: string
): Promise<void> {
  logger.info({ phone: maskPhone(phone), text }, '📨 Incoming message');

  // Get or create session
  let session = await getSession(phone);
  if (!session) {
    session = await createSession(phone, name);
    logger.info({ phone: maskPhone(phone) }, '🆕 New conversation started');
  }

  // Persist user message
  await persistMessage(session.conversationId, 'user', text, waMessageId);

  // Add to message history (keep last 20)
  session.messageHistory.push({ role: 'user', content: text });
  if (session.messageHistory.length > 20) session.messageHistory.shift();

  // Show typing indicator
  await whatsappService.sendTyping(phone);

  try {
    const reply = await routeMessage(session, text, phone);
    if (reply) {
      await whatsappService.sendText(phone, reply);
      await persistMessage(session.conversationId, 'assistant', reply);
      session.messageHistory.push({ role: 'assistant', content: reply });
    }
    await saveSession(session);
  } catch (err: any) {
    logger.error({ err: err.message, phone: maskPhone(phone) }, '❌ Error processing message');
    await whatsappService.sendText(
      phone,
      '😔 Maaf Kak, ada kendala teknis sebentar. Mohon coba lagi dalam beberapa saat ya!'
    );
  }
}

// ============================================
// MESSAGE ROUTER — berdasarkan stage
// ============================================
async function routeMessage(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string | null> {
  const stage = session.stage;

  // ── GREETING / INTENT DETECTION ──────────────────────────
  if (stage === 'greeting' || stage === 'intent_detection') {
    return handleIntentDetection(session, text, phone);
  }

  // ── RESERVATION STAGES ───────────────────────────────────
  if (stage.startsWith('res_')) {
    return handleReservationStage(session, text, phone);
  }

  // ── ORDER STAGES ─────────────────────────────────────────
  if (stage.startsWith('order_')) {
    return handleOrderStage(session, text, phone);
  }

  // ── BIG ORDER STAGES ─────────────────────────────────────
  if (stage.startsWith('big_')) {
    return handleBigOrderStage(session, text, phone);
  }

  // ── ESCALATED ────────────────────────────────────────────
  if (stage === 'escalated' || stage === 'completed') {
    return handlePostCompletion(session, text, phone);
  }

  return handleIntentDetection(session, text, phone);
}

// ============================================
// INTENT DETECTION HANDLER
// ============================================
async function handleIntentDetection(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string> {
  // First try keyword detection (fast)
  let intent = detectIntentFromKeywords(text);

  // If unclear, use AI
  if (intent === 'unknown' || intent === 'greeting') {
    const outletCtx = await outletService.getOutletContextForAI();
    const aiReply = await generateAIResponse(session, text, outletCtx);

    // Check if AI response contains action tags
    if (aiReply.includes('[ESCALATE]')) {
      session.stage = 'escalated';
      return aiReply.replace('[ESCALATE]', '').trim() +
        '\n\nSaya akan sambungkan Kakak dengan tim kami segera. Mohon tunggu ya! 🙏';
    }

    // Set stage to intent detection to continue conversation
    session.stage = 'intent_detection';
    return aiReply;
  }

  // Handle specific intents
  session.intent = intent;

  switch (intent) {
    case 'reservation':
      session.stage = 'res_asking_outlet';
      session.slots = {} as ReservationSlots;
      await updateConversationIntent(session.conversationId, intent);
      return buildGreetingForIntent('reservation', session.name);

    case 'online_order':
      session.stage = 'order_asking_outlet';
      session.slots = {} as OrderSlots;
      await updateConversationIntent(session.conversationId, intent);
      return buildGreetingForIntent('online_order', session.name);

    case 'big_order':
      session.stage = 'big_asking_event_type';
      session.slots = {} as BigOrderSlots;
      await updateConversationIntent(session.conversationId, intent);
      return buildGreetingForIntent('big_order', session.name);

    case 'complaint':
    case 'human_request':
      session.stage = 'escalated';
      await updateConversationIntent(session.conversationId, intent);
      return intent === 'complaint'
        ? '😔 Mohon maaf atas ketidaknyamanannya Kak. Kami akan segera menghubungkan ke tim kami untuk membantu. Sepintar apapun kami, kepuasan Kakak adalah prioritas utama kami! 🙏'
        : 'Tentu Kak! Kami akan sambungkan ke tim CS kami. Mohon tunggu sebentar ya, biasanya direspons dalam 2-5 menit. 😊';


    default:
      session.stage = 'intent_detection';
      return buildWelcomeMessage(session.name);
  }
}

// ============================================
// RESERVATION FLOW
// ============================================
async function handleReservationStage(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string> {
  const slots = session.slots as ReservationSlots;

  switch (session.stage) {
    case 'res_asking_outlet': {
      // Handle WhatsApp location message (pin drop)
      const loc = extractLocationFromText(text);
      if (loc) {
        const nearest = await outletService.getNearestOutlet(loc.lat, loc.lng);
        if (nearest) {
          slots.outletId = nearest.id;
          slots.outletName = nearest.name;
          session.stage = 'res_asking_date';
          return `📍 Saya temukan outlet terdekat dari lokasi Kakak:\n*${nearest.name}*\n${nearest.address}, ${nearest.city}\n\nMau reservasi di sini ya Kak? 😊\n\nMau reservasi tanggal berapa? (contoh: besok, Sabtu, 20 April)`;
        }
        return `Maaf Kak, saya tidak menemukan outlet terdekat dari lokasi Kakak 😔\n\nCoba sebut nama kota atau outlet-nya ya!`;
      }

      // Search outlet from user text
      const outlets = await outletService.searchOutlet(text);
      if (outlets.length === 0) {
        const allOutlets = await outletService.getActiveOutlets();
        const list = allOutlets.map((o, i) => `${i + 1}. ${o.name} — ${o.city}`).join('\n');
        return `Hmm, Kak, saya belum menemukan outlet yang dimaksud 🤔\n\nBerikut pilihan outlet kami:\n\n${list}\n\nMau reservasi di outlet mana Kak?`;
      }
      if (outlets.length === 1) {
        slots.outletId = outlets[0].id;
        slots.outletName = outlets[0].name;
        session.stage = 'res_asking_date';
        return `Oke, *${outlets[0].name}* ya Kak! 😊\n\nMau reservasi tanggal berapa? (contoh: besok, Sabtu, 20 April)`;
      }
      // Multiple matches — let user choose
      const list = outlets.map((o, i) => `${i + 1}. ${o.name}`).join('\n');
      return `Ada beberapa outlet yang cocok Kak:\n\n${list}\n\nBalas angkanya ya Kak (misal: 1)`;
    }

    case 'res_asking_date': {
      // Handle number choice if previous returned multiple outlets
      const num = parseInt(text.trim(), 10);
      if (!slots.outletId && !isNaN(num)) {
        const outlets = await outletService.getActiveOutlets();
        const chosen = outlets[num - 1];
        if (chosen) {
          slots.outletId = chosen.id;
          slots.outletName = chosen.name;
          return `Oke, *${chosen.name}* ya Kak! 😊\n\nMau reservasi tanggal berapa? (contoh: besok, Sabtu, 20 April)`;
        }
      }

      const parsedDate = parseIndonesianDate(text);
      if (!parsedDate) {
        return `Maaf Kak, saya kurang menangkap tanggalnya 😅\nCoba tulis seperti: "besok", "Sabtu", "20 April", atau "2026-04-20" ya Kak!`;
      }
      slots.date = parsedDate;
      session.stage = 'res_asking_time';
      return `Oke tanggal *${formatDateID(parsedDate)}* ya Kak! 📅\n\nMau jam berapa? (contoh: jam 7 malam, 19:00)`;
    }

    case 'res_asking_time': {
      const parsedTime = parseIndonesianTime(text);
      if (!parsedTime) {
        return `Maaf Kak, saya kurang menangkap jamnya 😅\nCoba tulis seperti: "jam 7 malam", "19:00", atau "pukul 18.30" ya Kak!`;
      }
      slots.time = parsedTime;
      session.stage = 'res_asking_party_size';
      return `Siap jam *${parsedTime}* ya Kak! ⏰\n\nUntuk berapa orang Kak?`;
    }

    case 'res_asking_party_size': {
      const numMatch = text.match(/\d+/);
      if (!numMatch) {
        return `Berapa orang Kak? Boleh tulis angkanya saja, contoh: 4 😊`;
      }
      const pax = parseInt(numMatch[0], 10);
      if (pax < 1 || pax > 500) {
        return `Hmm, jumlah orangnya ${pax} Kak? Untuk pesanan besar di atas 20 orang, sebaiknya lewat Big Order ya. Mau saya bantu proses Big Order?`;
      }
      slots.partySize = pax;
      session.stage = 'res_asking_name';
      return `Untuk *${pax} orang* ya Kak! 👥\n\nTerakhir, reservasi atas nama siapa ya Kak?`;
    }

    case 'res_asking_name': {
      slots.customerName = text.trim();
      session.stage = 'res_confirming';

      // Check for special request in the name (e.g., "Budi, ada colokan ga?")
      if (text.includes(',')) {
        const parts = text.split(',');
        slots.customerName = parts[0].trim();
        slots.specialRequest = parts.slice(1).join(',').trim();
      }

      const summary = reservationService.formatSummary(slots, slots.outletName ?? '-');
      return (
        summary +
        `\nApakah data di atas sudah benar Kak? 🙏\n\n✅ Balas *YA* untuk konfirmasi\n✏️ Balas *UBAH* jika ada yang perlu dikoreksi\n📝 Atau tambahkan catatan khusus jika ada`
      );
    }

    case 'res_confirming': {
      const lower = text.toLowerCase().trim();

      if (lower === 'ya' || lower === 'iya' || lower === 'yes' || lower === 'ok' || lower === 'benar') {
        // Create reservation
        const reservation = await reservationService.createReservation(
          session.conversationId, slots, phone
        );
        session.stage = 'res_completed';

        // Notify kasir (non-blocking)
        notificationService.notifyKasirReservation(reservation.id, phone).catch(
          (e) => logger.error(e, 'Failed to notify kasir')
        );

        const shortId = reservation.id.substring(0, 8).toUpperCase();
        return (
          `✅ *Reservasi berhasil dibuat!*\n\n` +
          `Nomor reservasi Kakak: *#${shortId}*\n\n` +
          `Tim outlet *${slots.outletName}* akan segera mengonfirmasi reservasi Kakak. ` +
          `Kakak akan mendapat notifikasi konfirmasi di sini ya! 😊\n\n` +
          `Terima kasih sudah memilih Waroeng Steak & Shake! 🥩❤️\n\n` +
          `Ada yang bisa dibantu lagi Kak?`
        );
      }

      if (lower === 'ubah' || lower === 'edit' || lower === 'ganti') {
        session.stage = 'res_asking_outlet';
        session.slots = {};
        return `Baik Kak, mari kita mulai lagi dari awal 😊\n\nMau reservasi di outlet mana?`;
      }

      // Treat as special request
      slots.specialRequest = text;
      session.stage = 'res_confirming';
      const summary = reservationService.formatSummary(slots, slots.outletName ?? '-');
      return `Catatan sudah ditambahkan ya Kak! 📝\n\n${summary}\nKonfirmasi? (Balas *YA* untuk lanjut)`;
    }

    case 'res_completed':
      session.stage = 'intent_detection';
      return handleIntentDetection(session, text, phone);

    default:
      session.stage = 'res_asking_outlet';
      return `Mau reservasi di outlet mana Kak? 😊`;
  }
}

// ============================================
// ONLINE ORDER FLOW
// ============================================
async function handleOrderStage(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string> {
  const slots = session.slots as OrderSlots;

  switch (session.stage) {
    case 'order_asking_outlet': {
      // Handle WhatsApp location pin
      const loc = extractLocationFromText(text);
      let outlets;
      if (loc) {
        const nearest = await outletService.getNearestOutlet(loc.lat, loc.lng);
        outlets = nearest ? [nearest] : [];
      } else {
        outlets = await outletService.searchOutlet(text);
      }

      if (outlets.length === 0) {
        const allOutlets = await outletService.getActiveOutlets();
        const list = allOutlets.map((o, i) => `${i + 1}. ${o.name} — ${o.city}`).join('\n');
        return `Hmm, saya belum menemukan outletnya Kak 🤔\n\nPilih outlet mana yang paling dekat dengan Kak:\n\n${list}\n\nBalas dengan angka atau nama outletnya ya!`;
      }

      const outlet = outlets[0];
      slots.outletId = outlet.id;
      slots.outletName = outlet.name;
      session.stage = 'order_sending_link';

      // Create order record
      const orderLink = outlet.order_link ?? `https://order.waroengss.com/${outlet.code.toLowerCase()}`;
      const order = await orderService.createOrder(
        session.conversationId, slots, phone, orderLink
      );

      // Notify kasir
      notificationService.notifyKasirOrder(order.id, phone).catch(
        (e) => logger.error(e, 'Failed to notify kasir for order')
      );

      session.stage = 'order_completed';
      return (
        `Berikut link untuk memesan di *${outlet.name}* Kak:\n\n` +
        `🔗 ${orderLink}\n\n` +
        `Klik link di atas untuk memilih menu dan checkout ya Kak! 😊\n` +
        `Pembayaran bisa langsung di link tersebut.\n\n` +
        `Setelah pesanan masuk, outlet akan langsung dinotifikasi dan segera memproses pesanan Kakak! 🥩\n\n` +
        `Ada yang bisa dibantu lagi Kak?`
      );
    }

    case 'order_completed':
      session.stage = 'intent_detection';
      return handleIntentDetection(session, text, phone);

    default:
      session.stage = 'order_asking_outlet';
      return `Mau pesan dari outlet mana Kak? Sebut nama kota atau nama outletnya ya! 😊`;
  }
}

// ============================================
// BIG ORDER FLOW
// ============================================
async function handleBigOrderStage(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string> {
  const slots = session.slots as BigOrderSlots;

  switch (session.stage) {
    case 'big_asking_event_type': {
      slots.eventType = text.trim();
      session.stage = 'big_asking_date';
      return `Wah seru Kak! Acara *${slots.eventType}* ya 🎉\n\nRencana tanggalnya kapan Kak? (Atau tulis "belum pasti" kalau masih fleksibel)`;
    }

    case 'big_asking_date': {
      const lower = text.toLowerCase();
      if (lower.includes('belum') || lower.includes('fleksibel') || lower.includes('tbd')) {
        slots.eventDate = undefined;
      } else {
        const parsed = parseIndonesianDate(text);
        slots.eventDate = parsed ?? text.trim();
      }
      session.stage = 'big_asking_pax';
      return `Oke Kak! 📅\n\nKira-kira untuk berapa orang Kak? (Estimasi saja tidak apa-apa)`;
    }

    case 'big_asking_pax': {
      const numMatch = text.match(/\d+/);
      if (numMatch) slots.estimatedPax = parseInt(numMatch[0], 10);

      // Check for budget in same message
      if (text.toLowerCase().includes('juta') || text.toLowerCase().includes('ribu')) {
        slots.budgetRange = text.replace(/\d+\s*orang/gi, '').trim();
      }

      session.stage = 'big_asking_contact';
      return `Siap untuk *${slots.estimatedPax ?? 'banyak'} orang* ya Kak! 👥\n\nSupaya tim kami bisa follow up, boleh Kak sebutkan:\n• Nama PIC (penanggung jawab)\n• Budget kira-kira (jika ada)\n• Catatan khusus lainnya`;
    }

    case 'big_asking_contact': {
      // Parse name and budget from this message using simple heuristics
      slots.contactName = session.name ?? text.split(',')[0].trim();
      if (text.includes(',')) {
        const parts = text.split(',');
        slots.contactName = parts[0].trim();
        slots.specialRequest = parts.slice(1).join(',').trim();
      } else {
        slots.specialRequest = text;
      }

      // Create big order inquiry
      const bigOrder = await bigOrderService.createBigOrder(
        session.conversationId, slots, phone
      );

      // Notify big order team
      notificationService.notifyBigOrderTeam(bigOrder.id, phone).catch(
        (e) => logger.error(e, 'Failed to notify big order team')
      );

      session.stage = 'big_completed';
      const summary = bigOrderService.formatSummary(slots);
      const shortId = bigOrder.id.substring(0, 8).toUpperCase();

      return (
        `${summary}\n` +
        `✅ *Inquiry Big Order berhasil dikirim!*\n\n` +
        `Nomor referensi: *#${shortId}*\n\n` +
        `Tim Big Order kami akan menghubungi Kakak dalam waktu 1x24 jam untuk diskusi lebih lanjut terkait menu, harga, dan teknis lainnya. 😊\n\n` +
        `Terima kasih sudah mempercayakan acara Kakak ke Waroeng Steak & Shake! 🥩❤️\n\n` +
        `Ada yang bisa dibantu lagi Kak?`
      );
    }

    case 'big_completed':
      session.stage = 'intent_detection';
      return handleIntentDetection(session, text, phone);

    default:
      session.stage = 'big_asking_event_type';
      return `Senang bisa membantu Big Order Kakak! 🎉\n\nBoleh ceritakan dulu Kak, untuk acara apa ini?`;
  }
}

// ============================================
// POST COMPLETION
// ============================================
async function handlePostCompletion(
  session: ConversationSession,
  text: string,
  phone: string
): Promise<string> {
  const lower = text.toLowerCase();

  // Check if user wants to do something new
  const newIntent = detectIntentFromKeywords(text);
  if (newIntent !== 'unknown' && newIntent !== 'greeting') {
    session.intent = undefined;
    session.slots = {};
    session.stage = 'greeting';
    return handleIntentDetection(session, text, phone);
  }

  if (lower.includes('terima kasih') || lower.includes('makasih') || lower.includes('thanks')) {
    session.stage = 'completed';
    await query(
      `UPDATE conversations SET status = 'completed', ended_at = NOW() WHERE id = $1`,
      [session.conversationId]
    );
    await clearSession(phone);
    return `Sama-sama Kak! 😊 Senang bisa membantu!\nJangan ragu chat lagi ya kalau butuh bantuan. Selamat menikmati! 🥩❤️`;
  }

  return `Ada lagi yang bisa saya bantu Kak? 😊\n\nKetik:\n• *Reservasi* — Booking meja\n• *Pesan Online* — Order delivery/pickup\n• *Big Order* — Pesanan besar/catering`;
}

// ============================================
// HELPERS
// ============================================
function buildWelcomeMessage(name?: string): string {
  const greeting = name ? `Halo Kak *${name}*! 😊` : `Halo Kak! 😊`;
  return (
    `${greeting} Selamat datang di *Waroeng Steak & Shake* 🥩\n\n` +
    `Saya Asisten Waroeng, siap membantu Kakak hari ini!\n\n` +
    `Apa yang bisa saya bantu Kak?\n\n` +
    `1️⃣ *Reservasi* — Booking meja di outlet\n` +
    `2️⃣ *Pesan Online* — Order delivery atau pickup\n` +
    `3️⃣ *Big Order* — Pesanan besar untuk acara/catering\n\n` +
    `Silakan ketik pilihanmu atau ceritakan kebutuhanmu Kak! 😊`
  );
}

function buildGreetingForIntent(intent: IntentType, name?: string): string {
  const kak = name ? `Kak *${name}*` : 'Kak';
  switch (intent) {
    case 'reservation':
      return `Siap ${kak}! Saya bantu reservasi meja ya 📅\n\nMau reservasi di outlet mana? Boleh sebut nama kota atau outlet-nya ya Kak!`;
    case 'online_order':
      return `Siap ${kak}! Saya bantu pesanan online ya 🛵\n\nMau pesan dari outlet mana? Sebut nama kota atau outlet-nya ya Kak!`;
    case 'big_order':
      return `Wah, Big Order nih ${kak}! 🎉\n\nSenang bisa membantu! Boleh ceritakan dulu Kak, ini untuk acara apa?`;
    default:
      return buildWelcomeMessage(name);
  }
}

async function updateConversationIntent(conversationId: string, intent: IntentType): Promise<void> {
  await query(`UPDATE conversations SET intent = $1 WHERE id = $2`, [intent, conversationId]);
}
