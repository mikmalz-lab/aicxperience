import { query } from '../config/database';
import { logger } from '../utils/logger';

export async function runMigrations(): Promise<void> {
  logger.info('🔄 Running database migrations...');

  await query(`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    -- ============================================
    -- OUTLETS
    -- ============================================
    CREATE TABLE IF NOT EXISTS outlets (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name            VARCHAR(255) NOT NULL,
      code            VARCHAR(20) UNIQUE NOT NULL,
      address         TEXT NOT NULL,
      city            VARCHAR(100) NOT NULL,
      province        VARCHAR(100) NOT NULL DEFAULT 'DI Yogyakarta',
      latitude        DECIMAL(10, 8),
      longitude       DECIMAL(11, 8),
      phone           VARCHAR(20),
      wa_kasir_number VARCHAR(20) NOT NULL,
      operating_hours JSONB NOT NULL DEFAULT '{}',
      order_link      TEXT,
      is_active       BOOLEAN DEFAULT true,
      max_capacity    INTEGER DEFAULT 100,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      updated_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- CONVERSATIONS
    -- ============================================
    CREATE TABLE IF NOT EXISTS conversations (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      wa_phone_number VARCHAR(20) NOT NULL,
      wa_name         VARCHAR(255),
      status          VARCHAR(30) DEFAULT 'active',
      intent          VARCHAR(50),
      outlet_id       UUID REFERENCES outlets(id),
      metadata        JSONB DEFAULT '{}',
      started_at      TIMESTAMPTZ DEFAULT NOW(),
      ended_at        TIMESTAMPTZ,
      last_message_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- MESSAGES
    -- ============================================
    CREATE TABLE IF NOT EXISTS messages (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
      role            VARCHAR(10) NOT NULL,
      content         TEXT NOT NULL,
      wa_message_id   VARCHAR(100),
      message_type    VARCHAR(20) DEFAULT 'text',
      metadata        JSONB DEFAULT '{}',
      created_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- RESERVATIONS
    -- ============================================
    CREATE TABLE IF NOT EXISTS reservations (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID REFERENCES conversations(id),
      outlet_id       UUID REFERENCES outlets(id) NOT NULL,
      customer_phone  VARCHAR(20) NOT NULL,
      customer_name   VARCHAR(255),
      date            DATE NOT NULL,
      time            TIME NOT NULL,
      party_size      INTEGER NOT NULL,
      special_request TEXT,
      status          VARCHAR(20) DEFAULT 'pending',
      confirmed_by    VARCHAR(255),
      confirmed_at    TIMESTAMPTZ,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      updated_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- ONLINE ORDERS
    -- ============================================
    CREATE TABLE IF NOT EXISTS online_orders (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID REFERENCES conversations(id),
      outlet_id       UUID REFERENCES outlets(id) NOT NULL,
      customer_phone  VARCHAR(20) NOT NULL,
      customer_name   VARCHAR(255),
      order_link      TEXT,
      order_type      VARCHAR(20) DEFAULT 'delivery',
      status          VARCHAR(20) DEFAULT 'pending',
      total_amount    DECIMAL(12,2),
      accepted_at     TIMESTAMPTZ,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      updated_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- BIG ORDERS
    -- ============================================
    CREATE TABLE IF NOT EXISTS big_orders (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID REFERENCES conversations(id),
      customer_phone  VARCHAR(20) NOT NULL,
      customer_name   VARCHAR(255),
      event_type      VARCHAR(100),
      event_date      DATE,
      estimated_pax   INTEGER,
      budget_range    VARCHAR(50),
      special_request TEXT,
      assigned_to     VARCHAR(255),
      status          VARCHAR(20) DEFAULT 'inquiry',
      notes           TEXT,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      updated_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- ============================================
    -- NOTIFICATION LOGS
    -- ============================================
    CREATE TABLE IF NOT EXISTS notification_logs (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      target_type     VARCHAR(20) NOT NULL,
      target_phone    VARCHAR(20) NOT NULL,
      reference_type  VARCHAR(30) NOT NULL,
      reference_id    UUID NOT NULL,
      message_content TEXT NOT NULL,
      status          VARCHAR(20) DEFAULT 'sent',
      retry_count     INTEGER DEFAULT 0,
      wa_message_id   VARCHAR(100),
      sent_at         TIMESTAMPTZ DEFAULT NOW(),
      delivered_at    TIMESTAMPTZ,
      read_at         TIMESTAMPTZ
    );

    -- ============================================
    -- INDEXES
    -- ============================================
    CREATE INDEX IF NOT EXISTS idx_conversations_phone ON conversations(wa_phone_number);
    CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
    CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_reservations_outlet_date ON reservations(outlet_id, date);
    CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);
    CREATE INDEX IF NOT EXISTS idx_online_orders_outlet ON online_orders(outlet_id, status);
    CREATE INDEX IF NOT EXISTS idx_notification_reference ON notification_logs(reference_type, reference_id);
  `);

  logger.info('✅ Migrations complete');
}
