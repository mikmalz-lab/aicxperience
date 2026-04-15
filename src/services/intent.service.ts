/**
 * Intent service — dedicated module for intent detection and slot filling.
 * Re-exports from ai.service for backward compatibility, and adds
 * higher-level intent resolution helpers used by the conversation engine.
 */

import { detectIntentFromKeywords, extractSlotsFromConversation } from './ai.service';
import { IntentType, ReservationSlots, BigOrderSlots, ConversationSession } from '../types';

export { detectIntentFromKeywords, extractSlotsFromConversation };

// ── Intent-to-stage mapping ───────────────────────────────────────────────────

export const INTENT_INITIAL_STAGE: Record<IntentType, string> = {
  reservation:    'res_asking_outlet',
  online_order:   'order_asking_outlet',
  big_order:      'big_asking_event_type',
  menu_info:      'intent_detection',
  outlet_info:    'intent_detection',
  complaint:      'escalated',
  human_request:  'escalated',
  greeting:       'greeting',
  unknown:        'intent_detection',
};

// ── Confidence scoring ────────────────────────────────────────────────────────

/**
 * Score how confident we are that an intent was correctly detected.
 * Higher = more confident.
 */
export function scoreIntent(text: string, intent: IntentType): number {
  const lower = text.toLowerCase();

  const strongSignals: Record<IntentType, string[]> = {
    reservation:    ['reservasi', 'booking', 'pesan meja'],
    online_order:   ['delivery', 'gofood', 'grabfood', 'order makanan'],
    big_order:      ['catering', 'big order', 'rombongan', '50 orang', '100 orang'],
    complaint:      ['komplain', 'kecewa', 'marah'],
    human_request:  ['bicara dengan cs', 'mau ngomong orang', 'hubungi manusia'],
    menu_info:      ['daftar menu', 'harga menu'],
    outlet_info:    ['jam buka', 'alamat outlet', 'lokasi'],
    greeting:       ['halo', 'hai', 'selamat pagi'],
    unknown:        [],
  };

  const signals = strongSignals[intent] ?? [];
  const strongMatch = signals.some((s) => lower.includes(s));
  return strongMatch ? 1.0 : 0.6;
}

// ── Slot validation ───────────────────────────────────────────────────────────

/**
 * Check which required reservation slots are still missing
 */
export function getMissingReservationSlots(slots: Partial<ReservationSlots>): string[] {
  const required: (keyof ReservationSlots)[] = [
    'outletId', 'date', 'time', 'partySize', 'customerName',
  ];
  return required.filter((k) => !slots[k]);
}

/**
 * Check which required big order slots are still missing
 */
export function getMissingBigOrderSlots(slots: Partial<BigOrderSlots>): string[] {
  const required: (keyof BigOrderSlots)[] = ['eventType', 'estimatedPax'];
  return required.filter((k) => !slots[k]);
}

/**
 * Returns true if reservation slots are fully filled
 */
export function isReservationComplete(slots: Partial<ReservationSlots>): boolean {
  return getMissingReservationSlots(slots).length === 0;
}

// ── Context-aware intent disambiguation ──────────────────────────────────────

/**
 * Disambiguate ambiguous intents using session context.
 * e.g. "iya" might mean "confirm reservation" if we're in confirming stage.
 */
export function disambiguateIntent(
  rawIntent: IntentType,
  session: ConversationSession
): IntentType {
  const stage = session.stage;

  // If user says "iya/ok" and we're in confirming stage → keep current intent
  if (
    (rawIntent === 'greeting' || rawIntent === 'unknown') &&
    stage.startsWith('res_') && session.intent
  ) {
    return session.intent;
  }

  if (
    (rawIntent === 'greeting' || rawIntent === 'unknown') &&
    stage.startsWith('big_') && session.intent
  ) {
    return session.intent;
  }

  return rawIntent;
}
