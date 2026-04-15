import { query } from '../config/database';
import { Outlet } from '../types';
import { logger } from '../utils/logger';

/**
 * Outlet service — handles outlet lookup and routing
 */
class OutletService {
  /**
   * Get all active outlets
   */
  async getActiveOutlets(): Promise<Outlet[]> {
    const result = await query<Outlet>(
      'SELECT * FROM outlets WHERE is_active = true ORDER BY name'
    );
    return result.rows;
  }

  /**
   * Find outlet by ID
   */
  async getOutletById(id: string): Promise<Outlet | null> {
    const result = await query<Outlet>('SELECT * FROM outlets WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }

  /**
   * Search outlet by name, city, or keyword
   */
  async searchOutlet(keyword: string): Promise<Outlet[]> {
    const lower = `%${keyword.toLowerCase()}%`;
    const result = await query<Outlet>(
      `SELECT * FROM outlets 
       WHERE is_active = true 
         AND (LOWER(name) LIKE $1 OR LOWER(city) LIKE $1 OR LOWER(address) LIKE $1 OR LOWER(code) LIKE $1)
       ORDER BY name`,
      [lower]
    );
    return result.rows;
  }

  /**
   * Find nearest outlet by coordinates
   */
  async getNearestOutlet(lat: number, lng: number): Promise<Outlet | null> {
    const result = await query<Outlet & { distance: number }>(
      `SELECT *, 
        (6371 * acos(
          cos(radians($1)) * cos(radians(latitude)) *
          cos(radians(longitude) - radians($2)) +
          sin(radians($1)) * sin(radians(latitude))
        )) AS distance
       FROM outlets
       WHERE is_active = true AND latitude IS NOT NULL
       ORDER BY distance
       LIMIT 1`,
      [lat, lng]
    );
    return result.rows[0] ?? null;
  }

  /**
   * Get outlet context string for AI prompt
   */
  async getOutletContextForAI(): Promise<string> {
    const outlets = await this.getActiveOutlets();
    if (outlets.length === 0) return 'Belum ada data outlet tersedia.';

    return outlets
      .map((o) => {
        const hours = this.formatHoursForDisplay(o.operating_hours);
        return `• ${o.name} (Kode: ${o.code})
  Alamat: ${o.address}, ${o.city}
  Jam Operasional: ${hours}
  Kapasitas: ${o.max_capacity} orang${o.order_link ? `\n  Link Order: ${o.order_link}` : ''}`;
      })
      .join('\n\n');
  }

  /**
   * Check if outlet is currently open
   */
  isOutletOpen(outlet: Outlet): boolean {
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const now = new Date();
    const day = days[now.getDay()];
    const hours = outlet.operating_hours[day];
    if (!hours) return false;

    const [openH, openM] = hours.open.split(':').map(Number);
    const [closeH, closeM] = hours.close.split(':').map(Number);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const openMinutes = openH * 60 + openM;
    const closeMinutes = closeH * 60 + closeM;

    return nowMinutes >= openMinutes && nowMinutes < closeMinutes;
  }

  private formatHoursForDisplay(hours: Record<string, any>): string {
    const dayMap: Record<string, string> = {
      mon: 'Sen', tue: 'Sel', wed: 'Rab', thu: 'Kam',
      fri: 'Jum', sat: 'Sab', sun: 'Min',
    };

    const parts: string[] = [];
    for (const [day, time] of Object.entries(hours)) {
      if (time) {
        parts.push(`${dayMap[day] ?? day} ${time.open}-${time.close}`);
      }
    }
    return parts.join(', ');
  }

  /**
   * Create a new outlet
   */
  async createOutlet(data: Partial<Outlet>): Promise<Outlet> {
    const result = await query<Outlet>(
      `INSERT INTO outlets (name, code, address, city, province, latitude, longitude, phone, wa_kasir_number, order_link, operating_hours, max_capacity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        data.name, data.code, data.address, data.city,
        data.province ?? 'Indonesia', data.latitude, data.longitude,
        data.phone, data.wa_kasir_number, data.order_link,
        JSON.stringify(data.operating_hours ?? {}), data.max_capacity ?? 100,
      ]
    );
    logger.info({ outletId: result.rows[0].id }, 'Outlet created');
    return result.rows[0];
  }

  /**
   * Update outlet
   */
  async updateOutlet(id: string, data: Partial<Outlet>): Promise<Outlet | null> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramIdx = 1;

    const updatable: (keyof Outlet)[] = [
      'name', 'address', 'city', 'phone', 'wa_kasir_number',
      'order_link', 'operating_hours', 'max_capacity', 'is_active',
    ];

    for (const field of updatable) {
      if (data[field] !== undefined) {
        fields.push(`${field} = $${paramIdx++}`);
        values.push(
          typeof data[field] === 'object' ? JSON.stringify(data[field]) : data[field]
        );
      }
    }

    if (fields.length === 0) return null;

    values.push(id);
    const result = await query<Outlet>(
      `UPDATE outlets SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${paramIdx} RETURNING *`,
      values
    );
    return result.rows[0] ?? null;
  }
}

export const outletService = new OutletService();
