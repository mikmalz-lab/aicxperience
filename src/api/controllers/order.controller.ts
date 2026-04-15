import { Request, Response } from 'express';
import { reservationService } from '../../services/reservation.service';
import { orderService } from '../../services/order.service';
import { bigOrderService } from '../../services/bigorder.service';
import { query } from '../../config/database';

// ── RESERVATIONS ─────────────────────────────────────────────────────────────

export async function listReservations(req: Request, res: Response): Promise<void> {
  const { outlet_id, date, status } = req.query;

  if (outlet_id) {
    const reservations = await reservationService.getByOutlet(outlet_id as string, {
      date: date as string,
      status: status as any,
    });
    res.json({ success: true, data: reservations });
    return;
  }

  const reservations = await reservationService.getPending();
  res.json({ success: true, data: reservations });
}

export async function confirmReservation(req: Request, res: Response): Promise<void> {
  const id = req.params.id as string;
  const { confirmed_by } = req.body;
  const reservation = await reservationService.confirmReservation(id, confirmed_by ?? 'admin');
  if (!reservation) {
    res.status(404).json({ success: false, message: 'Reservation not found or already confirmed' });
    return;
  }
  res.json({ success: true, data: reservation });
}

export async function cancelReservation(req: Request, res: Response): Promise<void> {
  const ok = await reservationService.cancelReservation(req.params.id as string);
  if (!ok) { res.status(404).json({ success: false, message: 'Reservation not found' }); return; }
  res.json({ success: true, message: 'Reservation cancelled' });
}

// ── ONLINE ORDERS ─────────────────────────────────────────────────────────────

export async function listOrders(req: Request, res: Response): Promise<void> {
  const { outlet_id } = req.query;
  if (outlet_id) {
    const orders = await orderService.getPendingByOutlet(outlet_id as string);
    res.json({ success: true, data: orders });
  } else {
    const result = await query('SELECT * FROM online_orders ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, data: result.rows });
  }
}

export async function updateOrderStatus(req: Request, res: Response): Promise<void> {
  const { status } = req.body;
  const ok = await orderService.updateStatus(req.params.id as string, status);
  if (!ok) { res.status(404).json({ success: false, message: 'Order not found' }); return; }
  res.json({ success: true, message: 'Order status updated' });
}

// ── BIG ORDERS ────────────────────────────────────────────────────────────────

export async function listBigOrders(req: Request, res: Response): Promise<void> {
  const orders = await bigOrderService.getPendingInquiries();
  res.json({ success: true, data: orders });
}

export async function updateBigOrderStatus(req: Request, res: Response): Promise<void> {
  const { status, assigned_to } = req.body;
  const ok = await bigOrderService.updateStatus(req.params.id as string, status, assigned_to);
  if (!ok) { res.status(404).json({ success: false, message: 'Big order not found' }); return; }
  res.json({ success: true, message: 'Big order updated' });
}
