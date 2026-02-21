import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { NotFoundError } from '../utils/errors';

const router = Router();

const createSchema = Joi.object({
  notification_id: Joi.string().uuid().required(),
  case_file_id: Joi.string().uuid(),
  task_type: Joi.string().valid('preparar_documento', 'cumplir_requerimiento', 'comparecer_tribunal', 'tarea_administrativa').required(),
  description: Joi.string().required(),
  due_date: Joi.string().isoDate(),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent').default('medium'),
  assigned_to: Joi.string().uuid(),
});

const updateSchema = Joi.object({
  task_type: Joi.string().valid('preparar_documento', 'cumplir_requerimiento', 'comparecer_tribunal', 'tarea_administrativa'),
  description: Joi.string(),
  due_date: Joi.string().isoDate().allow(null),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent'),
  assigned_to: Joi.string().uuid().allow(null),
  status: Joi.string().valid('pending', 'in_progress', 'completed', 'cancelled'),
});

const listQuerySchema = Joi.object({
  departmentId: Joi.string().uuid(),
  caseFileId: Joi.string().uuid(),
  notificationId: Joi.string().uuid(),
  assignedTo: Joi.string().uuid(),
  status: Joi.string().valid('pending', 'in_progress', 'completed', 'cancelled'),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent'),
  dueDateFrom: Joi.string().isoDate(),
  dueDateTo: Joi.string().isoDate(),
  sortBy: Joi.string().valid('due_date', 'priority', 'created_at', 'status').default('due_date'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(25),
});

// GET /api/tasks
router.get('/', authenticate, validate(listQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      departmentId, caseFileId, notificationId, assignedTo,
      status, priority, dueDateFrom, dueDateTo,
      sortBy, sortOrder, page, limit,
    } = req.query as any;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    // Filter by user's departments
    if (req.user!.role !== 'admin') {
      conditions.push(`n.department_id = ANY($${paramIdx++})`);
      params.push(req.user!.departmentIds);
    }

    if (departmentId) { conditions.push(`n.department_id = $${paramIdx++}`); params.push(departmentId); }
    if (caseFileId) { conditions.push(`t.case_file_id = $${paramIdx++}`); params.push(caseFileId); }
    if (notificationId) { conditions.push(`t.notification_id = $${paramIdx++}`); params.push(notificationId); }
    if (assignedTo) { conditions.push(`t.assigned_to = $${paramIdx++}`); params.push(assignedTo); }
    if (status) { conditions.push(`t.status = $${paramIdx++}`); params.push(status); }
    if (priority) { conditions.push(`t.priority = $${paramIdx++}`); params.push(priority); }
    if (dueDateFrom) { conditions.push(`t.due_date >= $${paramIdx++}`); params.push(dueDateFrom); }
    if (dueDateTo) { conditions.push(`t.due_date <= $${paramIdx++}`); params.push(dueDateTo); }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const offset = (page - 1) * limit;

    const countResult = await query(
      `SELECT COUNT(*) FROM tasks t
       LEFT JOIN notifications n ON t.notification_id = n.id
       ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const sortColumn = `t.${sortBy}`;
    const order = sortOrder === 'asc' ? 'ASC' : 'DESC';

    const result = await query(
      `SELECT t.*,
              n.subject as notification_subject, n.received_at as notification_received_at,
              cf.case_number, cf.case_name,
              u.name as assigned_to_name,
              creator.name as created_by_name
       FROM tasks t
       LEFT JOIN notifications n ON t.notification_id = n.id
       LEFT JOIN case_files cf ON t.case_file_id = cf.id
       LEFT JOIN users u ON t.assigned_to = u.id
       LEFT JOIN users creator ON t.created_by = creator.id
       ${whereClause}
       ORDER BY ${sortColumn} ${order} NULLS LAST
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

// GET /api/tasks/:id
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `SELECT t.*,
              n.subject as notification_subject, n.received_at as notification_received_at,
              cf.case_number, cf.case_name,
              u.name as assigned_to_name,
              creator.name as created_by_name
       FROM tasks t
       LEFT JOIN notifications n ON t.notification_id = n.id
       LEFT JOIN case_files cf ON t.case_file_id = cf.id
       LEFT JOIN users u ON t.assigned_to = u.id
       LEFT JOIN users creator ON t.created_by = creator.id
       WHERE t.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) throw new NotFoundError('Task');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks
router.post('/', authenticate, validate(createSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { notification_id, case_file_id, task_type, description, due_date, priority, assigned_to } = req.body;

    // If no case_file_id provided, get it from the notification
    let finalCaseFileId = case_file_id;
    if (!finalCaseFileId) {
      const { rows } = await query('SELECT case_file_id FROM notifications WHERE id = $1', [notification_id]);
      if (rows.length > 0) {
        finalCaseFileId = rows[0].case_file_id;
      }
    }

    const { rows } = await query(
      `INSERT INTO tasks (notification_id, case_file_id, task_type, description, due_date, priority, assigned_to, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [notification_id, finalCaseFileId, task_type, description, due_date, priority, assigned_to, req.user!.userId]
    );

    // Update notification status
    await query(
      "UPDATE notifications SET status = 'pending_tasks' WHERE id = $1 AND status != 'completed'",
      [notification_id]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// PUT /api/tasks/:id
router.put('/:id', authenticate, validate(updateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    for (const [key, val] of Object.entries(req.body)) {
      if (val !== undefined) {
        updates.push(`${key} = $${idx++}`);
        values.push(val);
      }
    }

    if (updates.length === 0) return res.json({ success: true, data: null });

    values.push(req.params.id);
    const { rows } = await query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (rows.length === 0) throw new NotFoundError('Task');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query('DELETE FROM tasks WHERE id = $1 RETURNING id', [req.params.id]);
    if (rows.length === 0) throw new NotFoundError('Task');
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// POST /api/tasks/:id/complete
router.post('/:id/complete', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `UPDATE tasks SET status = 'completed', completed_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );

    if (rows.length === 0) throw new NotFoundError('Task');

    // Check if all tasks for the notification are completed
    const task = rows[0];
    if (task.notification_id) {
      const { rows: pending } = await query(
        "SELECT COUNT(*) FROM tasks WHERE notification_id = $1 AND status != 'completed' AND status != 'cancelled'",
        [task.notification_id]
      );
      if (parseInt(pending[0].count, 10) === 0) {
        await query(
          "UPDATE notifications SET status = 'completed' WHERE id = $1",
          [task.notification_id]
        );
      }
    }

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
