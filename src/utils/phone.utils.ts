/**
 * Normalize phone number to international format without '+'
 * e.g. "08123456789" → "628123456789"
 * e.g. "+62 812-3456-789" → "628123456789"
 */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('+62')) return digits.slice(1);
  return digits;
}

/**
 * Format phone for display
 * e.g. "628123456789" → "+62 812-3456-789"
 */
export function formatPhoneDisplay(phone: string): string {
  const normalized = normalizePhone(phone);
  if (normalized.startsWith('62')) {
    const local = '0' + normalized.slice(2);
    return local.replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
  }
  return phone;
}

/**
 * Mask phone for logging (privacy)
 * e.g. "628123456789" → "6281234****89"
 */
export function maskPhone(phone: string): string {
  if (phone.length <= 6) return phone;
  return phone.slice(0, 6) + '****' + phone.slice(-2);
}
