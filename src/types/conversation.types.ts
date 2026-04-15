/**
 * Conversation-specific type definitions.
 * These are re-exported from src/types/index.ts for backward compatibility.
 */

export type {
  ConversationStatus,
  IntentType,
  Conversation,
  Message,
  ConversationSession,
  ConversationStage,
  ChatMessage,
  ReservationSlots,
  OrderSlots,
  BigOrderSlots,
} from './index';

// ── Extended types for API responses ─────────────────────────────────────────

import type { Conversation, Message } from './index';

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export interface ConversationListResponse {
  success: boolean;
  data: Conversation[];
  total: number;
  page: number;
  limit: number;
}

export interface ConversationDetailResponse {
  success: boolean;
  data: ConversationWithMessages;
}

// ── Takeover / Human Handoff ──────────────────────────────────────────────────

export interface TakeoverRequest {
  agent_name: string;   // Name of CS agent taking over
  note?: string;        // Optional handoff note
}

export interface TakeoverResponse {
  success: boolean;
  conversation_id: string;
  taken_over_by: string;
  taken_over_at: string;
}

// ── Conversation filters ──────────────────────────────────────────────────────

export interface ConversationFilter {
  status?: 'active' | 'completed' | 'escalated' | 'waiting_human';
  intent?: string;
  outlet_id?: string;
  from_date?: string;
  to_date?: string;
  phone?: string;
  page?: number;
  limit?: number;
}
