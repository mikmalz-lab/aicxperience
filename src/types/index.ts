// ============================================
// OUTLET
// ============================================
export interface Outlet {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  province: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  wa_kasir_number: string;
  operating_hours: OperatingHours;
  is_active: boolean;
  max_capacity: number;
  order_link?: string;
  created_at: string;
  updated_at: string;
}

export interface OperatingHours {
  [day: string]: { open: string; close: string } | null;
  // 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
}

// ============================================
// CONVERSATION
// ============================================
export type ConversationStatus = 'active' | 'completed' | 'escalated' | 'waiting_human';
export type IntentType =
  | 'greeting'
  | 'reservation'
  | 'online_order'
  | 'big_order'
  | 'menu_info'
  | 'outlet_info'
  | 'complaint'
  | 'human_request'
  | 'unknown';

export interface Conversation {
  id: string;
  wa_phone_number: string;
  wa_name?: string;
  status: ConversationStatus;
  intent?: IntentType;
  outlet_id?: string;
  metadata: Record<string, any>;
  started_at: string;
  ended_at?: string;
  last_message_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  wa_message_id?: string;
  message_type: 'text' | 'image' | 'location' | 'interactive';
  metadata: Record<string, any>;
  created_at: string;
}

// ============================================
// CONVERSATION SESSION (in-memory / Redis)
// ============================================
export interface ConversationSession {
  conversationId: string;
  phone: string;
  name?: string;
  intent?: IntentType;
  outletId?: string;
  stage: ConversationStage;
  slots: ReservationSlots | OrderSlots | BigOrderSlots | {};
  messageHistory: ChatMessage[];
  lastActivity: number;
}

export type ConversationStage =
  | 'greeting'
  | 'intent_detection'
  // Reservation stages
  | 'res_asking_outlet'
  | 'res_asking_date'
  | 'res_asking_time'
  | 'res_asking_party_size'
  | 'res_asking_name'
  | 'res_confirming'
  | 'res_completed'
  // Online order stages
  | 'order_asking_outlet'
  | 'order_sending_link'
  | 'order_completed'
  // Big order stages
  | 'big_asking_event_type'
  | 'big_asking_date'
  | 'big_asking_pax'
  | 'big_asking_contact'
  | 'big_completed'
  // Special
  | 'escalated'
  | 'completed';

// ============================================
// SLOTS
// ============================================
export interface ReservationSlots {
  outletId?: string;
  outletName?: string;
  date?: string;
  time?: string;
  partySize?: number;
  customerName?: string;
  specialRequest?: string;
}

export interface OrderSlots {
  outletId?: string;
  outletName?: string;
  orderType?: 'delivery' | 'pickup';
}

export interface BigOrderSlots {
  eventType?: string;
  eventDate?: string;
  estimatedPax?: number;
  budgetRange?: string;
  specialRequest?: string;
  contactName?: string;
}

// ============================================
// CHAT MESSAGE (for LLM context)
// ============================================
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// ============================================
// RESERVATION
// ============================================
export type ReservationStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export interface Reservation {
  id: string;
  conversation_id?: string;
  outlet_id: string;
  customer_phone: string;
  customer_name?: string;
  date: string;
  time: string;
  party_size: number;
  special_request?: string;
  status: ReservationStatus;
  confirmed_by?: string;
  confirmed_at?: string;
  created_at: string;
  updated_at: string;
}

// ============================================
// ONLINE ORDER
// ============================================
export type OrderStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export interface OnlineOrder {
  id: string;
  conversation_id?: string;
  outlet_id: string;
  customer_phone: string;
  customer_name?: string;
  order_link?: string;
  order_type: 'delivery' | 'pickup';
  status: OrderStatus;
  total_amount?: number;
  accepted_at?: string;
  created_at: string;
  updated_at: string;
}

// ============================================
// BIG ORDER
// ============================================
export type BigOrderStatus = 'inquiry' | 'quoted' | 'confirmed' | 'completed' | 'cancelled';

export interface BigOrder {
  id: string;
  conversation_id?: string;
  customer_phone: string;
  customer_name?: string;
  event_type?: string;
  event_date?: string;
  estimated_pax?: number;
  budget_range?: string;
  special_request?: string;
  assigned_to?: string;
  status: BigOrderStatus;
  notes?: string;
  created_at: string;
  updated_at: string;
}

// ============================================
// NOTIFICATION
// ============================================
export interface NotificationPayload {
  referenceType: 'reservation' | 'online_order' | 'big_order';
  referenceId: string;
  kasirPhone: string;
  outletId: string;
  messageContent: string;
  attempt: number;
}
