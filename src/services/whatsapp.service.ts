import axios, { AxiosInstance } from 'axios';
import { env } from '../config/env';
import { logger } from '../utils/logger';

/**
 * Evolution API service — wraps all WhatsApp send operations
 */
class WhatsAppService {
  private client: AxiosInstance;
  private instance: string;

  constructor() {
    this.instance = env.evolution.instanceName;
    this.client = axios.create({
      baseURL: `${env.evolution.apiUrl}`,
      headers: {
        'apikey': env.evolution.apiKey,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    });
  }

  /**
   * Send plain text message
   */
  async sendText(to: string, text: string): Promise<string | null> {
    try {
      const res = await this.client.post(`/message/sendText/${this.instance}`, {
        number: to,
        text,
        delay: 1000,
      });
      const messageId = res.data?.key?.id ?? null;
      logger.debug({ to, messageId }, '📤 Message sent');
      return messageId;
    } catch (err: any) {
      logger.error({ err: err.message, to }, '❌ Failed to send WA message');
      return null;
    }
  }

  /**
   * Send message with quick reply buttons (up to 3 buttons)
   */
  async sendButtons(to: string, body: string, buttons: { id: string; text: string }[]): Promise<void> {
    try {
      await this.client.post(`/message/sendButtons/${this.instance}`, {
        number: to,
        title: '',
        description: body,
        footer: 'Waroeng Steak & Shake 🥩',
        buttons: buttons.map((b) => ({ buttonId: b.id, buttonText: { displayText: b.text }, type: 1 })),
      });
    } catch (err: any) {
      // Fallback: kirim text biasa jika buttons tidak support
      logger.warn({ err: err.message }, '⚠️ Buttons not supported, falling back to text');
      const textFallback =
        body +
        '\n\n' +
        buttons.map((b, i) => `${i + 1}. ${b.text}`).join('\n') +
        '\n\nBalas dengan angka pilihanmu ya Kak 😊';
      await this.sendText(to, textFallback);
    }
  }

  /**
   * Send list menu
   */
  async sendList(
    to: string,
    body: string,
    buttonText: string,
    sections: { title: string; rows: { rowId: string; title: string; description?: string }[] }[]
  ): Promise<void> {
    try {
      await this.client.post(`/message/sendList/${this.instance}`, {
        number: to,
        title: 'Pilih Layanan',
        description: body,
        footerText: 'Waroeng Steak & Shake 🥩',
        buttonText,
        sections,
      });
    } catch (err: any) {
      logger.warn({ err: err.message }, '⚠️ List not supported, falling back to text');
      const textFallback =
        body + '\n\n' + sections.flatMap((s) => s.rows.map((r, i) => `${i + 1}. ${r.title}`)).join('\n');
      await this.sendText(to, textFallback);
    }
  }

  /**
   * Mark message as read
   */
  async markAsRead(messageId: string, remoteJid: string): Promise<void> {
    try {
      await this.client.post(`/message/markMessageAsRead/${this.instance}`, {
        readMessages: [{ id: messageId, fromMe: false, remoteJid }],
      });
    } catch (_) {
      // Non-critical, ignore
    }
  }

  /**
   * Send typing indicator
   */
  async sendTyping(to: string, durationMs = 2000): Promise<void> {
    try {
      await this.client.post(`/chat/presence/${this.instance}`, {
        number: to,
        delay: durationMs,
        presence: 'composing',
      });
    } catch (_) {
      // Non-critical, ignore
    }
  }
}

export const whatsappService = new WhatsAppService();
