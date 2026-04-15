import dotenv from 'dotenv';
dotenv.config();

import { z } from 'zod';

const envSchema = z.object({
  PORT: z.string().default('3000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  EVOLUTION_API_URL: z.string(),
  EVOLUTION_API_KEY: z.string(),
  EVOLUTION_INSTANCE_NAME: z.string().default('waroeng-official'),
  OPENAI_API_KEY: z.string(),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_MAX_TOKENS: z.string().default('1024'),
  LLM_TEMPERATURE: z.string().default('0.7'),
  KASIR_REMINDER_INTERVAL_MS: z.string().default('60000'),
  KASIR_MAX_REMINDERS: z.string().default('10'),
  ESCALATION_PHONE: z.string().default(''),
  ADMIN_API_KEY: z.string(),
  WA_VERIFY_TOKEN: z.string().default('waroeng-verify'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = {
  port: parseInt(parsed.data.PORT, 10),
  nodeEnv: parsed.data.NODE_ENV,
  isDev: parsed.data.NODE_ENV === 'development',
  databaseUrl: parsed.data.DATABASE_URL,
  redisUrl: parsed.data.REDIS_URL,
  evolution: {
    apiUrl: parsed.data.EVOLUTION_API_URL,
    apiKey: parsed.data.EVOLUTION_API_KEY,
    instanceName: parsed.data.EVOLUTION_INSTANCE_NAME,
  },
  openai: {
    apiKey: parsed.data.OPENAI_API_KEY,
    model: parsed.data.LLM_MODEL,
    maxTokens: parseInt(parsed.data.LLM_MAX_TOKENS, 10),
    temperature: parseFloat(parsed.data.LLM_TEMPERATURE),
  },
  notification: {
    reminderIntervalMs: parseInt(parsed.data.KASIR_REMINDER_INTERVAL_MS, 10),
    maxReminders: parseInt(parsed.data.KASIR_MAX_REMINDERS, 10),
    escalationPhone: parsed.data.ESCALATION_PHONE,
  },
  adminApiKey: parsed.data.ADMIN_API_KEY,
  waVerifyToken: parsed.data.WA_VERIFY_TOKEN,
};
