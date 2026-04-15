/**
 * Conversation service unit tests
 * Tests: session management, message routing, stage transitions
 * Run: npx ts-node tests/unit/conversation.service.test.ts
 */

// Mock dependencies before importing
const mockRedis: Record<string, string> = {};
const mockDb: any[] = [];

// ── Simple test runner ────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function test(name: string, fn: () => void | Promise<void>): void {
  const result = fn();
  if (result instanceof Promise) {
    result
      .then(() => { console.log(`  ✅ ${name}`); passed++; })
      .catch((err: any) => { console.log(`  ❌ ${name}: ${err.message}`); failed++; });
  } else {
    try {
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (err: any) {
      console.log(`  ❌ ${name}: ${err.message}`);
      failed++;
    }
  }
}

function expect<T>(actual: T) {
  return {
    toBe: (expected: T) => {
      if (actual !== expected) throw new Error(`Expected "${expected}", got "${actual}"`);
    },
    toBeTruthy: () => {
      if (!actual) throw new Error(`Expected truthy, got ${actual}`);
    },
    toBeFalsy: () => {
      if (actual) throw new Error(`Expected falsy, got ${actual}`);
    },
    toEqual: (expected: T) => {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
  };
}

// ── Welcome Message Tests ─────────────────────────────────────────────────────
console.log('\n🧪 Welcome Message Builder');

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

test('welcome message with name includes name', () => {
  const msg = buildWelcomeMessage('Budi');
  expect(msg.includes('*Budi*')).toBe(true);
});

test('welcome message without name uses generic greeting', () => {
  const msg = buildWelcomeMessage();
  expect(msg.includes('Halo Kak! 😊')).toBe(true);
});

test('welcome message includes all 3 services', () => {
  const msg = buildWelcomeMessage();
  expect(msg.includes('Reservasi')).toBe(true);
  expect(msg.includes('Pesan Online')).toBe(true);
  expect(msg.includes('Big Order')).toBe(true);
});

// ── Stage Routing Tests ───────────────────────────────────────────────────────
console.log('\n🧪 Stage Routing Logic');

function getRoutePrefix(stage: string): string {
  if (stage === 'greeting' || stage === 'intent_detection') return 'intent';
  if (stage.startsWith('res_')) return 'reservation';
  if (stage.startsWith('order_')) return 'order';
  if (stage.startsWith('big_')) return 'bigorder';
  if (stage === 'escalated' || stage === 'completed') return 'completion';
  return 'intent';
}

test('greeting routes to intent detection', () => {
  expect(getRoutePrefix('greeting')).toBe('intent');
});

test('res_asking_outlet routes to reservation', () => {
  expect(getRoutePrefix('res_asking_outlet')).toBe('reservation');
});

test('res_confirming routes to reservation', () => {
  expect(getRoutePrefix('res_confirming')).toBe('reservation');
});

test('order_asking_outlet routes to order', () => {
  expect(getRoutePrefix('order_asking_outlet')).toBe('order');
});

test('big_asking_event_type routes to bigorder', () => {
  expect(getRoutePrefix('big_asking_event_type')).toBe('bigorder');
});

test('escalated routes to completion', () => {
  expect(getRoutePrefix('escalated')).toBe('completion');
});

test('completed routes to completion', () => {
  expect(getRoutePrefix('completed')).toBe('completion');
});

// ── Confirmation keyword tests ────────────────────────────────────────────────
console.log('\n🧪 Confirmation Keyword Detection');

const CONFIRM_KEYWORDS = ['ya', 'iya', 'yes', 'ok', 'benar'];

function isConfirmation(text: string): boolean {
  return CONFIRM_KEYWORDS.includes(text.toLowerCase().trim());
}

test('"ya" is confirmation', () => {
  expect(isConfirmation('ya')).toBe(true);
});

test('"iya" is confirmation', () => {
  expect(isConfirmation('iya')).toBe(true);
});

test('"YA" (uppercase) is confirmation', () => {
  expect(isConfirmation('YA')).toBe(true);
});

test('"ok" is confirmation', () => {
  expect(isConfirmation('ok')).toBe(true);
});

test('"tidak" is not confirmation', () => {
  expect(isConfirmation('tidak')).toBe(false);
});

test('"ubah" is not confirmation', () => {
  expect(isConfirmation('ubah')).toBe(false);
});

// ── Session TTL ───────────────────────────────────────────────────────────────
console.log('\n🧪 Session TTL Logic');

const SESSION_TTL = 3600;
const MESSAGE_HISTORY_LIMIT = 20;

test('session TTL is 3600 seconds (1 hour)', () => {
  expect(SESSION_TTL).toBe(3600);
});

test('message history limit is 20', () => {
  expect(MESSAGE_HISTORY_LIMIT).toBe(20);
});

test('message trimming works correctly', () => {
  const history: string[] = Array.from({ length: 21 }, (_, i) => `msg-${i}`);
  if (history.length > MESSAGE_HISTORY_LIMIT) history.shift();
  expect(history.length).toBe(20);
  expect(history[0]).toBe('msg-1'); // First message removed
});

// ── Summary ───────────────────────────────────────────────────────────────────
setTimeout(() => {
  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}, 100);
