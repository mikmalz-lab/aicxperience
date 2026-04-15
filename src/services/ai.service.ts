import OpenAI from 'openai';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { ChatMessage, IntentType, ConversationSession } from '../types';

const openai = new OpenAI({ apiKey: env.openai.apiKey });

// ============================================
// SYSTEM PROMPT
// ============================================
function buildSystemPrompt(outletContext: string, activePromos: string): string {
  return `Kamu adalah Asisten AI untuk Waroeng Steak & Shake, restoran steak favorit keluarga Indonesia.

IDENTITAS:
- Nama: "Asisten Waroeng" 
- Gaya bahasa: Ramah, hangat, sopan. Gunakan Bahasa Indonesia casual tapi tetap profesional.
- Panggil konsumen dengan "Kak"
- Gunakan emoji yang relevan tapi secukupnya (tidak berlebihan)

TUGAS UTAMA (pilih salah satu berdasarkan kebutuhan konsumen):
1. RESERVASI - Bantu konsumen booking meja di outlet
2. PESANAN ONLINE - Kirimkan link order ke konsumen
3. BIG ORDER - Kumpulkan informasi untuk pesanan besar (catering/event)

ATURAN PENTING:
- Jika konsumen tidak jelas tujuannya, tawarkan 3 pilihan di atas
- Kumpulkan informasi secara natural dalam percakapan, jangan kaku seperti mengisi formulir
- Jangan pernah memberikan informasi yang kamu tidak tahu
- Jika konsumen frustasi, minta maaf & tawarkan untuk dihubungkan ke tim kami
- Selalu konfirmasi ringkasan sebelum memproses reservasi
- Jangan pernah menjanjikan harga, diskon, atau ketersediaan yang kamu tidak yakin

DATA OUTLET:
${outletContext}

PROMO AKTIF:
${activePromos || 'Tidak ada promo khusus saat ini. Pantau terus ya Kak! 😊'}

CATATAN TEKNIS:
- Jika konsumen mau reservasi, kumpulkan: outlet, tanggal, jam, jumlah orang, nama
- Jika konsumen mau pesan online, tanyakan outlet/area lalu kirim link
- Jika konsumen mau big order, kumpulkan: jenis acara, tanggal, estimasi jumlah orang, budget (opsional)
- Jika ada keluhan atau request khusus yang di luar kemampuanmu, respond dengan: [ESCALATE]
- Jika reservasi sudah lengkap datanya, respond dengan: [RESERVATION_COMPLETE]
- Jika pesanan online sudah diproses, respond dengan: [ORDER_COMPLETE]
- Jika big order sudah terkumpul datanya, respond dengan: [BIG_ORDER_COMPLETE]`;
}

// ============================================
// INTENT DETECTION
// ============================================
const INTENT_KEYWORDS: Record<IntentType, string[]> = {
  reservation: [
    'reservasi', 'booking', 'book', 'pesan tempat', 'pesan meja', 'buat reservasi',
    'mau duduk', 'tempatnya', 'meja', 'book meja',
  ],
  online_order: [
    'pesan makan', 'order', 'beli', 'delivery', 'antar', 'pesan makanan',
    'mau makan', 'mau order', 'ojek', 'grabfood', 'gofood', 'shopeeFood',
  ],
  big_order: [
    'big order', 'catering', 'pesan banyak', 'banyak porsi', 'event', 'acara',
    'arisan', 'ulang tahun', 'pernikahan', 'corporate', 'kantor', 'buka puasa bersama',
    '50 orang', '100 orang', 'rombongan', 'massal',
  ],
  menu_info: [
    'menu', 'makanan apa', 'ada apa aja', 'harga', 'berapa harga', 'daftar menu',
    'pilihan menu', 'ada steak apa',
  ],
  outlet_info: [
    'outlet', 'cabang', 'lokasi', 'dimana', 'jam buka', 'tutup jam', 'alamat',
    'terdekat', 'maps', 'google maps',
  ],
  complaint: [
    'komplain', 'kecewa', 'mengecewakan', 'buruk', 'jelek', 'tidak enak',
    'dingin', 'lama', 'pesanan salah', 'protes', 'kesal', 'marah',
  ],
  human_request: [
    'cs', 'customer service', 'manusia', 'orang beneran', 'admin', 
    'bicara dengan', 'hubungi', 'sambungkan',
  ],
  greeting: [
    'halo', 'halo', 'hai', 'hi', 'hey', 'selamat', 'pagi', 'siang', 'malam', 'sore',
    'assalamualaikum', 'permisi', 'hei',
  ],
  unknown: [],
};

export function detectIntentFromKeywords(text: string): IntentType {
  const lower = text.toLowerCase();

  // Priority order: specific intents first
  const priorityOrder: IntentType[] = [
    'complaint', 'human_request', 'big_order', 'reservation', 'online_order',
    'menu_info', 'outlet_info', 'greeting', 'unknown',
  ];

  for (const intent of priorityOrder) {
    const keywords = INTENT_KEYWORDS[intent];
    if (keywords.some((kw) => lower.includes(kw))) {
      return intent;
    }
  }

  return 'unknown';
}

// ============================================
// AI CHAT COMPLETION
// ============================================
export async function generateAIResponse(
  session: ConversationSession,
  userMessage: string,
  outletContext: string,
  activePromos = ''
): Promise<string> {
  const systemPrompt = buildSystemPrompt(outletContext, activePromos);

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...session.messageHistory.map((m) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    })),
  ];

  try {
    const response = await openai.chat.completions.create({
      model: env.openai.model,
      messages,
      max_tokens: env.openai.maxTokens,
      temperature: env.openai.temperature,
    });

    const reply = response.choices[0]?.message?.content ?? '';
    logger.debug({ tokens: response.usage }, 'LLM tokens used');
    return reply;
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ OpenAI API error');
    throw err;
  }
}

// ============================================
// SLOT EXTRACTION via AI
// ============================================
export async function extractSlotsFromConversation(
  conversationText: string,
  intentType: 'reservation' | 'big_order'
): Promise<Record<string, any>> {
  const schema =
    intentType === 'reservation'
      ? `{
    "outlet_name": "nama outlet pilihan konsumen atau null",
    "date": "tanggal dalam format YYYY-MM-DD atau null",
    "time": "jam dalam format HH:MM atau null", 
    "party_size": "jumlah orang sebagai number atau null",
    "customer_name": "nama konsumen atau null",
    "special_request": "permintaan khusus atau null"
  }`
      : `{
    "event_type": "jenis acara (ulang tahun/pernikahan/corporate/dll) atau null",
    "event_date": "tanggal dalam format YYYY-MM-DD atau null",
    "estimated_pax": "estimasi jumlah orang sebagai number atau null",
    "budget_range": "budget range atau null",
    "contact_name": "nama PIC atau null"
  }`;

  const prompt = `Dari percakapan berikut, ekstrak informasi ke format JSON ini: ${schema}

Percakapan:
${conversationText}

Kembalikan HANYA JSON, tidak ada teks lain.`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
      temperature: 0,
    });

    const raw = response.choices[0]?.message?.content ?? '{}';
    const cleaned = raw.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    logger.error({ err }, '❌ Slot extraction failed');
    return {};
  }
}
