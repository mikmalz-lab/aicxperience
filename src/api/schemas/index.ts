import { z } from 'zod';

// ── Outlet ────────────────────────────────────────────────────────────────────

export const CreateOutletSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9-]+$/, 'Code must be uppercase letters, numbers, and hyphens only'),
  address: z.string().min(5).max(255),
  city: z.string().min(2).max(100),
  province: z.string().min(2).max(100).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  phone: z.string().regex(/^\d{8,15}$/, 'Phone must be 8-15 digits').optional(),
  wa_kasir_number: z.string().regex(/^628\d{8,13}$/, 'wa_kasir_number must start with 628 and be 11-16 digits'),
  order_link: z.string().url('order_link must be a valid URL').optional(),
  max_capacity: z.number().int().min(1).max(10000).optional(),
  operating_hours: z.record(
    z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    z.object({
      open: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM'),
      close: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM'),
    }).nullable()
  ).optional(),
});

export const UpdateOutletSchema = CreateOutletSchema.partial().extend({
  is_active: z.boolean().optional(),
});

// ── Reservation ───────────────────────────────────────────────────────────────

export const ConfirmReservationSchema = z.object({
  confirmed_by: z.string().min(1).max(100).optional(),
});

export const CancelReservationSchema = z.object({
  reason: z.string().max(500).optional(),
});

// ── Online Order ──────────────────────────────────────────────────────────────

export const UpdateOrderStatusSchema = z.object({
  status: z.enum(['pending', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled'], {
    errorMap: () => ({ message: 'status must be one of: pending, accepted, preparing, ready, delivered, cancelled' }),
  }),
});

// ── Big Order ─────────────────────────────────────────────────────────────────

export const UpdateBigOrderSchema = z.object({
  status: z.enum(['inquiry', 'quoted', 'confirmed', 'completed', 'cancelled'], {
    errorMap: () => ({ message: 'status must be one of: inquiry, quoted, confirmed, completed, cancelled' }),
  }).optional(),
  assigned_to: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
});

// ── Conversation ──────────────────────────────────────────────────────────────

export const TakeoverConversationSchema = z.object({
  agent_name: z.string().min(1, 'agent_name is required').max(100),
  note: z.string().max(500).optional(),
});

// ── Analytics ─────────────────────────────────────────────────────────────────

export const AnalyticsDaysQuerySchema = z.object({
  days: z.string().regex(/^\d+$/, 'days must be a positive integer').optional(),
});

// ── Type exports ──────────────────────────────────────────────────────────────

export type CreateOutletInput = z.infer<typeof CreateOutletSchema>;
export type UpdateOutletInput = z.infer<typeof UpdateOutletSchema>;
export type ConfirmReservationInput = z.infer<typeof ConfirmReservationSchema>;
export type CancelReservationInput = z.infer<typeof CancelReservationSchema>;
export type UpdateOrderStatusInput = z.infer<typeof UpdateOrderStatusSchema>;
export type UpdateBigOrderInput = z.infer<typeof UpdateBigOrderSchema>;
export type TakeoverConversationInput = z.infer<typeof TakeoverConversationSchema>;
