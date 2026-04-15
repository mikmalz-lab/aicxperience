/**
 * Notification service unit tests
 * Tests: kasir reply parsing, reminder logic, escalation thresholds
 * Run: npx ts-node tests/unit/notification.service.test.ts
 */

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
    toBeNull: () => {
      if (actual !== null) throw new Error(`Expected null, got "${actual}"`);
    },
    toBeTruthy: () => {
      if (!actual) throw new Error(`Expected truthy, got ${actual}`);
    },
  };
}

// ── Kasir Reply Parsing (extracted from notification.service.ts) ──────────────
console.log('\n🧪 Kasir Reply Parsing');

interface ParsedReply {
  action: 'confirm' | 'reject' | null;
  shortId: string | null;
}

function parseKasirReply(message: string): ParsedReply {
  const lower = message.toLowerCase().trim();
  const okMatch = lower.match(/^(ok|terima|siap|konfirmasi|acc)\s+([a-f0-9-]{8})/i);
  const rejectMatch = lower.match(/^(tolak|cancel|batal)\s+([a-f0-9-]{8})/i);

  if (okMatch) return { action: 'confirm', shortId: okMatch[2] };
  if (rejectMatch) return { action: 'reject', shortId: rejectMatch[2] };
  return { action: null, shortId: null };
}

test('parses "OK abc12345" as confirm', () => {
  const result = parseKasirReply('OK abc12345');
  expect(result.action).toBe('confirm');
  expect(result.shortId).toBe('abc12345');
});

test('parses "TERIMA abc12345" as confirm', () => {
  const result = parseKasirReply('TERIMA abc12345');
  expect(result.action).toBe('confirm');
});

test('parses "siap abc12345" as confirm', () => {
  const result = parseKasirReply('siap abc12345');
  expect(result.action).toBe('confirm');
});

test('parses "TOLAK abc12345" as reject', () => {
  const result = parseKasirReply('TOLAK abc12345');
  expect(result.action).toBe('reject');
  expect(result.shortId).toBe('abc12345');
});

test('parses "batal abc12345" as reject', () => {
  const result = parseKasirReply('batal abc12345');
  expect(result.action).toBe('reject');
});

test('returns null for random message', () => {
  const result = parseKasirReply('Halo, ada masalah nih');
  expect(result.action).toBeNull();
  expect(result.shortId).toBeNull();
});

test('returns null for "ok" without ID', () => {
  const result = parseKasirReply('ok saya siap');
  expect(result.action).toBeNull();
});

test('case insensitive: "OK" matches', () => {
  const result = parseKasirReply('ok abc12345');
  expect(result.action).toBe('confirm');
});

// ── Reminder escalation threshold ─────────────────────────────────────────────
console.log('\n🧪 Escalation Threshold Logic');

function shouldEscalate(attempt: number, escalationThreshold = 5): boolean {
  return attempt >= escalationThreshold;
}

test('attempt 5 triggers escalation', () => {
  expect(shouldEscalate(5)).toBe(true);
});

test('attempt 6 triggers escalation', () => {
  expect(shouldEscalate(6)).toBe(true);
});

test('attempt 4 does not escalate', () => {
  expect(shouldEscalate(4)).toBe(false);
});

test('attempt 1 does not escalate', () => {
  expect(shouldEscalate(1)).toBe(false);
});

// ── Reminder message format ───────────────────────────────────────────────────
console.log('\n🧪 Reminder Message Format');

function buildReminderMessage(attempt: number, shortId: string): string {
  const urgencyPrefix = attempt >= 5 ? '🚨 *URGENT!* ' : '⚠️ ';
  return (
    `${urgencyPrefix}*REMINDER #${attempt} — Belum Dikonfirmasi!*\n\n` +
    `Pesanan ID: *${shortId}*\n\n` +
    `✅ Balas *OK ${shortId}* untuk terima\n` +
    `❌ Balas *TOLAK ${shortId}* untuk tolak`
  );
}

test('reminder includes attempt number', () => {
  const msg = buildReminderMessage(3, 'abc12345');
  expect(msg.includes('#3')).toBe(true);
});

test('reminder includes shortId', () => {
  const msg = buildReminderMessage(1, 'abc12345');
  expect(msg.includes('abc12345')).toBe(true);
});

test('urgent prefix for attempt >= 5', () => {
  const msg = buildReminderMessage(5, 'abc12345');
  expect(msg.includes('🚨')).toBe(true);
});

test('normal prefix for attempt < 5', () => {
  const msg = buildReminderMessage(3, 'abc12345');
  expect(msg.includes('⚠️')).toBe(true);
  expect(msg.includes('🚨')).toBe(false);
});

// ── Summary ───────────────────────────────────────────────────────────────────
console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
