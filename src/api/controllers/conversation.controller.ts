import { Request, Response } from 'express';
import { query } from '../../config/database';
import { parsePagination } from '../../types/common.types';
import { logger } from '../../utils/logger';

export async function listConversations(req: Request, res: Response): Promise<void> {
  try {
    const { status, intent, phone } = req.query;
    const { page, limit, offset } = parsePagination(req.query);

    const conditions: string[] = [];
    const params: any[] = [];
    let idx = 1;

    if (status) {
      conditions.push(`status = $${idx++}`);
      params.push(status);
    }
    if (intent) {
      conditions.push(`intent = $${idx++}`);
      params.push(intent);
    }
    if (phone) {
      conditions.push(`wa_phone_number LIKE $${idx++}`);
      params.push(`%${phone}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await query(`SELECT COUNT(*) as total FROM conversations ${whereClause}`, params);
    const total = parseInt(countResult.rows[0].total, 10);

    const result = await query(
      `SELECT * FROM conversations ${whereClause} ORDER BY started_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: result.rows,
      total,
      page,
      limit,
    });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ listConversations error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function getConversation(req: Request, res: Response): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const convResult = await query(`SELECT * FROM conversations WHERE id = $1`, [id]);

    if (convResult.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Conversation not found' });
      return;
    }

    const messagesResult = await query(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    const conversation = convResult.rows[0];
    conversation.messages = messagesResult.rows;

    res.json({ success: true, data: conversation });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ getConversation error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

/**
 * POST /api/conversations/:id/takeover
 * Mark a conversation as taken over by a human CS agent
 */
export async function takeoverConversation(req: Request, res: Response): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const agent_name = req.body.agent_name as string | undefined;
    const note = req.body.note as string | undefined;

    if (!agent_name) {
      res.status(400).json({ success: false, message: 'agent_name is required' });
      return;
    }

    const result = await query(
      `UPDATE conversations
       SET status = 'waiting_human',
           metadata = metadata || $1::jsonb,
           updated_at = NOW()
       WHERE id = $2 AND status != 'completed'
       RETURNING *`,
      [JSON.stringify({ taken_over_by: agent_name, taken_over_at: new Date().toISOString(), note }), id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Conversation not found or already completed' });
      return;
    }

    logger.info({ id, agent_name }, '👨‍💻 Conversation taken over by agent');
    res.json({
      success: true,
      conversation_id: id,
      taken_over_by: agent_name,
      taken_over_at: new Date().toISOString(),
    });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ takeoverConversation error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
