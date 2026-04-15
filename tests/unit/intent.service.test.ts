import { detectIntentFromKeywords } from '../../src/services/ai.service';
import { getMissingReservationSlots, scoreIntent, isReservationComplete } from '../../src/services/intent.service';
import type { ReservationSlots } from '../../src/types';

// ── Simple test runner (no external deps) ────────────────────────────────────
// Run with: npx ts-node tests/unit/intent.service.test.ts

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err: any) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

function expect<T>(actual: T) {
  return {
    toBe: (expected: T) => {
      if (actual !== expected) throw new Error(`Expected "${expected}", got "${actual}"`);
    },
    toContain: (expected: string) => {
      if (!(actual as any[]).includes(expected)) {
        throw new Error(`Expected array to contain "${expected}", got ${JSON.stringify(actual)}`);
      }
    },
    toHaveLength: (len: number) => {
      if ((actual as any[]).length !== len) {
        throw new Error(`Expected length ${len}, got ${(actual as any[]).length}`);
      }
    },
  };
}

// ── Intent Keyword Detection Tests ───────────────────────────────────────────
console.log('\n🧪 Intent Keyword Detection');

test('detects reservasi', () => {
  expect(detectIntentFromKeywords('mau reservasi meja dong')).toBe('reservation');
});

test('detects booking', () => {
  expect(detectIntentFromKeywords('booking buat 4 orang')).toBe('reservation');
});

test('detects online order - delivery', () => {
  expect(detectIntentFromKeywords('pesan delivery ke rumah')).toBe('online_order');
});

test('detects online order - gofood', () => {
  expect(detectIntentFromKeywords('bisa order via gofood ga')).toBe('online_order');
});

test('detects big order - catering', () => {
  expect(detectIntentFromKeywords('butuh catering untuk acara nikahan')).toBe('big_order');
});

test('detects big order - rombongan', () => {
  expect(detectIntentFromKeywords('kami rombongan 50 orang dari kantor')).toBe('big_order');
});

test('detects complaint', () => {
  expect(detectIntentFromKeywords('makanan saya dingin, komplain nih')).toBe('complaint');
});

test('detects human request', () => {
  expect(detectIntentFromKeywords('mau bicara dengan cs please')).toBe('human_request');
});

test('detects greeting', () => {
  expect(detectIntentFromKeywords('halo, selamat pagi')).toBe('greeting');
});

test('returns unknown for unrelated text', () => {
  expect(detectIntentFromKeywords('blablabla xyzxyzxyz')).toBe('unknown');
});

test('complaint takes priority over other intents', () => {
  expect(detectIntentFromKeywords('mau reservasi tapi komplain dulu')).toBe('complaint');
});

test('big_order takes priority over online_order', () => {
  expect(detectIntentFromKeywords('mau order untuk acara 100 orang')).toBe('big_order');
});

// ── Slot Validation Tests ─────────────────────────────────────────────────────
console.log('\n🧪 Reservation Slot Validation');

test('returns all missing slots for empty slots', () => {
  const missing = getMissingReservationSlots({});
  expect(missing).toContain('outletId');
  expect(missing).toContain('date');
  expect(missing).toContain('time');
  expect(missing).toContain('partySize');
  expect(missing).toContain('customerName');
  expect(missing).toHaveLength(5);
});

test('returns empty array for complete slots', () => {
  const slots: ReservationSlots = {
    outletId: 'abc-123',
    date: '2026-04-20',
    time: '18:00',
    partySize: 4,
    customerName: 'Budi',
  };
  const missing = getMissingReservationSlots(slots);
  expect(missing).toHaveLength(0);
});

test('isReservationComplete returns false for partial slots', () => {
  const slots: Partial<ReservationSlots> = { outletId: 'abc', date: '2026-04-20' };
  if (isReservationComplete(slots as ReservationSlots)) {
    throw new Error('Should not be complete');
  }
});

test('isReservationComplete returns true for full slots', () => {
  const slots: ReservationSlots = {
    outletId: 'abc-123',
    date: '2026-04-20',
    time: '18:00',
    partySize: 4,
    customerName: 'Budi',
  };
  if (!isReservationComplete(slots)) {
    throw new Error('Should be complete');
  }
});

// ── Intent Confidence Scoring ─────────────────────────────────────────────────
console.log('\n🧪 Intent Confidence Scoring');

test('strong signal gives score 1.0', () => {
  const score = scoreIntent('mau reservasi meja dong', 'reservation');
  if (score !== 1.0) throw new Error(`Expected 1.0, got ${score}`);
});

test('weak signal gives score 0.6', () => {
  const score = scoreIntent('mau pesan sesuatu', 'reservation');
  if (score !== 0.6) throw new Error(`Expected 0.6, got ${score}`);
});

// ── Summary ───────────────────────────────────────────────────────────────────
console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
