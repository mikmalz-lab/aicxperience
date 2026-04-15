import { Request, Response } from 'express';
import { outletService } from '../../services/outlet.service';

export async function listOutlets(req: Request, res: Response): Promise<void> {
  const outlets = await outletService.getActiveOutlets();
  res.json({ success: true, data: outlets, total: outlets.length });
}

export async function getOutlet(req: Request, res: Response): Promise<void> {
  const outlet = await outletService.getOutletById(req.params.id as string);
  if (!outlet) { res.status(404).json({ success: false, message: 'Outlet not found' }); return; }
  res.json({ success: true, data: outlet });
}

export async function createOutlet(req: Request, res: Response): Promise<void> {
  try {
    const outlet = await outletService.createOutlet(req.body);
    res.status(201).json({ success: true, data: outlet });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function updateOutlet(req: Request, res: Response): Promise<void> {
  try {
    const outlet = await outletService.updateOutlet(req.params.id as string, req.body);
    if (!outlet) { res.status(404).json({ success: false, message: 'Outlet not found' }); return; }
    res.json({ success: true, data: outlet });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function searchOutlets(req: Request, res: Response): Promise<void> {
  const keyword = req.query['q'] as string;
  if (!keyword) { res.status(400).json({ success: false, message: 'Query param q is required' }); return; }
  const outlets = await outletService.searchOutlet(keyword);
  res.json({ success: true, data: outlets });
}

export async function deactivateOutlet(req: Request, res: Response): Promise<void> {
  try {
    const outlet = await outletService.updateOutlet(req.params['id'] as string, { is_active: false });
    if (!outlet) { res.status(404).json({ success: false, message: 'Outlet not found' }); return; }
    res.json({ success: true, message: 'Outlet deactivated', data: outlet });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}
