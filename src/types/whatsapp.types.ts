/**
 * Evolution API webhook payload types
 */
export interface EvolutionWebhookPayload {
  event: string;
  instance: string;
  data: EvolutionMessageData;
  destination: string;
  date_time: string;
  sender: string;
  server_url: string;
  apikey: string;
}

export interface EvolutionMessageData {
  key: {
    remoteJid: string;       // e.g. "6281234567890@s.whatsapp.net"
    fromMe: boolean;
    id: string;
  };
  pushName?: string;         // WA display name
  message?: {
    conversation?: string;   // Plain text message
    extendedTextMessage?: { text: string };
    imageMessage?: { caption?: string };
    locationMessage?: { degreesLatitude: number; degreesLongitude: number };
    buttonsResponseMessage?: { selectedDisplayText: string; selectedButtonId: string };
    listResponseMessage?: { title: string; singleSelectReply: { selectedRowId: string } };
  };
  messageType: string;
  messageTimestamp: number;
  instanceId: string;
  source: string;
}

/**
 * Extract sender phone number from JID
 * e.g. "6281234567890@s.whatsapp.net" → "6281234567890"
 */
export function extractPhoneFromJid(jid: string): string {
  return jid.replace('@s.whatsapp.net', '').replace('@c.us', '');
}

/**
 * Extract text content from Evolution API message
 */
export function extractMessageText(data: EvolutionMessageData): string | null {
  const msg = data.message;
  if (!msg) return null;

  if (msg.conversation) return msg.conversation;
  if (msg.extendedTextMessage?.text) return msg.extendedTextMessage.text;
  if (msg.imageMessage?.caption) return msg.imageMessage.caption;
  if (msg.buttonsResponseMessage?.selectedButtonId) {
    return msg.buttonsResponseMessage.selectedDisplayText;
  }
  if (msg.listResponseMessage?.singleSelectReply) {
    return msg.listResponseMessage.title;
  }
  // Return a special sentinel for location messages so the conversation engine can handle them
  if (msg.locationMessage) {
    const { degreesLatitude, degreesLongitude } = msg.locationMessage;
    return `__LOCATION__:${degreesLatitude},${degreesLongitude}`;
  }
  return null;
}

/**
 * Extract lat/lng from a location sentinel string produced by extractMessageText.
 * Returns null if the text is not a location message.
 */
export function extractLocationFromText(text: string): { lat: number; lng: number } | null {
  if (!text.startsWith('__LOCATION__:')) return null;
  const [lat, lng] = text.replace('__LOCATION__:', '').split(',').map(Number);
  if (isNaN(lat) || isNaN(lng)) return null;
  return { lat, lng };
}
