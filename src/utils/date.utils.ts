import dayjs from 'dayjs';
import 'dayjs/locale/id';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(customParseFormat);
dayjs.extend(relativeTime);
dayjs.locale('id');

/**
 * Parse natural language date from Bahasa Indonesia
 * e.g. "besok", "lusa", "Senin depan", "15 April"
 */
export function parseIndonesianDate(text: string): string | null {
  const lower = text.toLowerCase().trim();
  const today = dayjs();

  if (lower.includes('besok')) return today.add(1, 'day').format('YYYY-MM-DD');
  if (lower.includes('lusa')) return today.add(2, 'day').format('YYYY-MM-DD');
  if (lower.includes('hari ini') || lower.includes('sekarang')) return today.format('YYYY-MM-DD');

  // Day of week mapping
  const dayMap: Record<string, number> = {
    senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6, minggu: 0,
  };
  for (const [dayName, dayNum] of Object.entries(dayMap)) {
    if (lower.includes(dayName)) {
      let diff = dayNum - today.day();
      if (diff <= 0) diff += 7;
      return today.add(diff, 'day').format('YYYY-MM-DD');
    }
  }

  // Try parse "15 April", "15/4", "15-04-2026"
  const formats = ['D MMMM YYYY', 'D MMMM', 'D/M/YYYY', 'D-M-YYYY', 'YYYY-MM-DD'];
  for (const fmt of formats) {
    const parsed = dayjs(text, fmt, 'id', true);
    if (parsed.isValid()) {
      // If no year in parsed, assume current year
      const year = parsed.year() < 2020 ? today.year() : parsed.year();
      return parsed.year(year).format('YYYY-MM-DD');
    }
  }

  return null;
}

/**
 * Parse natural language time (24 or 12 hr) in Bahasa Indonesia
 * e.g. "jam 6 sore", "18:00", "pukul 7 malam"
 */
export function parseIndonesianTime(text: string): string | null {
  const lower = text.toLowerCase();

  // Extract hours & minutes from patterns like "jam 6", "18:30", "pukul 19.00"
  const timeMatch = lower.match(/(\d{1,2})[.:](\d{2})/);
  if (timeMatch) {
    const h = parseInt(timeMatch[1], 10);
    const m = parseInt(timeMatch[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // "jam 6", "pukul 7", "6 sore", "7 malam"
  const hourMatch = lower.match(/(?:jam|pukul|pk\.?|pk)\s*(\d{1,2})/);
  if (hourMatch) {
    let h = parseInt(hourMatch[1], 10);
    if (lower.includes('sore') || lower.includes('malam')) {
      if (h < 12) h += 12;
    } else if (lower.includes('pagi') || lower.includes('subuh')) {
      if (h === 12) h = 0;
    }
    return `${String(h).padStart(2, '0')}:00`;
  }

  // Plain number like "18" or "19"
  const plainHour = lower.match(/^(\d{1,2})$/);
  if (plainHour) {
    const h = parseInt(plainHour[1], 10);
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, '0')}:00`;
  }

  return null;
}

export function formatDateID(dateStr: string): string {
  return dayjs(dateStr).locale('id').format('dddd, D MMMM YYYY');
}

export function formatTimeHHMM(timeStr: string): string {
  return timeStr.substring(0, 5);
}
