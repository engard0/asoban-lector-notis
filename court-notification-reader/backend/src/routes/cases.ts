import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { NotFoundError } from '../utils/errors';

const router = Router();

const listQuerySchema = Joi.object({
  departmentId: Joi.string().uuid(),
  search: Joi.string().max(200),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(25),
});

// GET /api/cases
router.get('/', authenticate, validate(listQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { departmentId, search, page, limit } = req.query as any;
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    if (req.user!.role !== 'admin') {
      conditions.push(`cf.department_id = ANY($${paramIdx++})`);
      params.push(req.user!.departmentIds);
    }

    if (departmentId) {
      conditions.push(`cf.department_id = $${paramIdx++}`);
      params.push(departmentId);
    }

    if (search) {
      conditions.push(`(cf.case_number ILIKE $${paramIdx} OR cf.case_name ILIKE $${paramIdx} OR cf.client_name ILIKE $${paramIdx})`);
      params.push(`%${search}%`);
      paramIdx++;
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const offset = (page - 1) * limit;

    const countResult = await query(`SELECT COUNT(*) FROM case_files cf ${whereClause}`, params);
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await query(
      `SELECT cf.*,
              d.name as department_name,
              (SELECT COUNT(*) FROM notifications WHERE case_file_id = cf.id) as notification_count,
              (SELECT COUNT(*) FROM tasks WHERE case_file_id = cf.id AND status != 'completed') as pending_task_count
       FROM case_files cf
       LEFT JOIN departments d ON cf.department_id = d.id
       ${whereClause}
       ORDER BY cf.case_number
       LIMIT $${paramIdx++} OFFSET $${paramIdx++}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/cases/:id
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `SELECT cf.*, d.name as department_name
       FROM case_files cf
       LEFT JOIN departments d ON cf.department_id = d.id
       WHERE cf.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) throw new NotFoundError('Case file');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/cases/:id/notifications
router.get('/:id/notifications', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `SELECT n.id, n.subject, n.received_at, n.status, n.match_status, n.notification_types,
              n.extracted_case_number, n.extracted_court_type
       FROM notifications n WHERE n.case_file_id = $1
       ORDER BY n.received_at DESC`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/cases/:id/tasks
router.get('/:id/tasks', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `SELECT t.*, u.name as assigned_to_name
       FROM tasks t LEFT JOIN users u ON t.assigned_to = u.id
       WHERE t.case_file_id = $1 ORDER BY t.due_date ASC NULLS LAST`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
