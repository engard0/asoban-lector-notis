import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { query } from '../db/pool';
import { authenticate, requireDepartment } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { NotFoundError, ValidationError } from '../utils/errors';

const router = Router();

const listQuerySchema = Joi.object({
  departmentId: Joi.string().uuid(),
  caseFileId: Joi.string().uuid(),
  status: Joi.string().valid('new', 'reviewing', 'matched', 'pending_tasks', 'completed', 'failed'),
  matchStatus: Joi.string().valid('pending', 'matched', 'ambiguous', 'unmatched', 'manual'),
  dateFrom: Joi.string().isoDate(),
  dateTo: Joi.string().isoDate(),
  notificationType: Joi.string(),
  search: Joi.string().max(200),
  sortBy: Joi.string().valid('received_at', 'case_number', 'status').default('received_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(25),
});

const updateSchema = Joi.object({
  date_of_receipt: Joi.string().isoDate(),
  notification_types: Joi.array().items(Joi.string()),
  relevant_info: Joi.string().allow(''),
  case_file_id: Joi.string().uuid().allow(null),
});

const reviewSchema = Joi.object({
  date_of_receipt: Joi.string().isoDate(),
  notification_types: Joi.array().items(Joi.string()),
  relevant_info: Joi.string().allow(''),
});

// GET /api/notifications
router.get('/', authenticate, validate(listQuerySchema, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      departmentId, caseFileId, status, matchStatus,
      dateFrom, dateTo, notificationType, search,
      sortBy, sortOrder, page, limit,
    } = req.query as any;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    // Filter by user's departments unless admin
    if (req.user!.role !== 'admin') {
      conditions.push(`n.department_id = ANY($${paramIdx++})`);
      params.push(req.user!.departmentIds);
    }

    if (departmentId) {
      conditions.push(`n.department_id = $${paramIdx++}`);
      params.push(departmentId);
    }
    if (caseFileId) {
      conditions.push(`n.case_file_id = $${paramIdx++}`);
      params.push(caseFileId);
    }
    if (status) {
      conditions.push(`n.status = $${paramIdx++}`);
      params.push(status);
    }
    if (matchStatus) {
      conditions.push(`n.match_status = $${paramIdx++}`);
      params.push(matchStatus);
    }
    if (dateFrom) {
      conditions.push(`n.received_at >= $${paramIdx++}`);
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push(`n.received_at <= $${paramIdx++}`);
      params.push(dateTo);
    }
    if (notificationType) {
      conditions.push(`$${paramIdx++} = ANY(n.notification_types)`);
      params.push(notificationType);
    }
    if (search) {
      conditions.push(`(n.subject ILIKE $${paramIdx} OR n.extracted_case_number ILIKE $${paramIdx} OR cf.case_name ILIKE $${paramIdx})`);
      params.push(`%${search}%`);
      paramIdx++;
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const offset = (page - 1) * limit;

    // Get total count
    const countResult = await query(
      `SELECT COUNT(*) FROM notifications n LEFT JOIN case_files cf ON n.case_file_id = cf.id ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    // Allowed sort columns (whitelist for safety)
    const sortColumn = sortBy === 'case_number' ? 'cf.case_number' : `n.${sortBy}`;
    const order = sortOrder === 'asc' ? 'ASC' : 'DESC';

    // Get paginated results
    const result = await query(
      `SELECT n.id, n.department_id, n.case_file_id, n.message_id, n.subject,
              n.email_from, n.received_at, n.date_of_receipt,
              n.extracted_court_type, n.extracted_case_number, n.extracted_proceeding_type,
              n.confidence_scores, n.match_status, n.notification_types,
              n.status, n.reviewed_at, n.created_at,
              cf.case_number, cf.case_name,
              d.name as department_name,
              (SELECT COUNT(*) FROM attachments WHERE notification_id = n.id) as attachment_count,
              (SELECT COUNT(*) FROM tasks WHERE notification_id = n.id) as task_count
       FROM notifications n
       LEFT JOIN case_files cf ON n.case_file_id = cf.id
       LEFT JOIN departments d ON n.department_id = d.id
       ${whereClause}
       ORDER BY ${sortColumn} ${order}
       LIMIT $${paramIdx++} OFFSET $${paramIdx++}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/notifications/:id
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `SELECT n.*,
              cf.case_number, cf.case_name, cf.court_type as case_court_type,
              cf.judicial_district as case_judicial_district,
              cf.proceeding_type as case_proceeding_type,
              d.name as department_name,
              u.name as reviewed_by_name
       FROM notifications n
       LEFT JOIN case_files cf ON n.case_file_id = cf.id
       LEFT JOIN departments d ON n.department_id = d.id
       LEFT JOIN users u ON n.reviewed_by = u.id
       WHERE n.id = $1`,
      [req.params.id]
    );

    if (rows.length === 0) throw new NotFoundError('Notification');

    // Get attachments
    const { rows: attachments } = await query(
      'SELECT id, original_filename, stored_filename, file_extension, mime_type, file_size, drive_file_id, drive_web_view_link, is_processed FROM attachments WHERE notification_id = $1',
      [req.params.id]
    );

    // Get tasks
    const { rows: tasks } = await query(
      `SELECT t.*, u.name as assigned_to_name
       FROM tasks t LEFT JOIN users u ON t.assigned_to = u.id
       WHERE t.notification_id = $1 ORDER BY t.created_at DESC`,
      [req.params.id]
    );

    res.json({
      success: true,
      data: {
        ...rows[0],
        attachments,
        tasks,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/notifications/:id
router.put('/:id', authenticate, validate(updateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { date_of_receipt, notification_types, relevant_info, case_file_id } = req.body;

    // Validate date is not in the future
    if (date_of_receipt && new Date(date_of_receipt) > new Date()) {
      throw new ValidationError('Date of receipt cannot be in the future');
    }

    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (date_of_receipt !== undefined) {
      updates.push(`date_of_receipt = $${idx++}`);
      values.push(date_of_receipt);
    }
    if (notification_types !== undefined) {
      updates.push(`notification_types = $${idx++}`);
      values.push(notification_types);
    }
    if (relevant_info !== undefined) {
      updates.push(`relevant_info = $${idx++}`);
      values.push(relevant_info);
    }
    if (case_file_id !== undefined) {
      updates.push(`case_file_id = $${idx++}`);
      values.push(case_file_id);
      updates.push(`match_status = 'manual'`);
    }

    if (updates.length === 0) {
      return res.json({ success: true, data: null });
    }

    values.push(req.params.id);
    const { rows } = await query(
      `UPDATE notifications SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (rows.length === 0) throw new NotFoundError('Notification');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/:id/review
router.post('/:id/review', authenticate, validate(reviewSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { date_of_receipt, notification_types, relevant_info } = req.body;

    if (date_of_receipt && new Date(date_of_receipt) > new Date()) {
      throw new ValidationError('Date of receipt cannot be in the future');
    }

    const { rows } = await query(
      `UPDATE notifications SET
        date_of_receipt = COALESCE($1, date_of_receipt),
        notification_types = COALESCE($2, notification_types),
        relevant_info = COALESCE($3, relevant_info),
        reviewed_by = $4,
        reviewed_at = NOW(),
        status = CASE
          WHEN status = 'new' THEN 'reviewing'
          ELSE status
        END
      WHERE id = $5 RETURNING *`,
      [date_of_receipt, notification_types, relevant_info, req.user!.userId, req.params.id]
    );

    if (rows.length === 0) throw new NotFoundError('Notification');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/:id/assign-case
router.post('/:id/assign-case', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { caseFileId } = req.body;
    if (!caseFileId) throw new ValidationError('caseFileId is required');

    // Verify case file exists
    const { rows: caseFiles } = await query('SELECT id FROM case_files WHERE id = $1', [caseFileId]);
    if (caseFiles.length === 0) throw new NotFoundError('Case file');

    const { rows } = await query(
      `UPDATE notifications SET case_file_id = $1, match_status = 'manual' WHERE id = $2 RETURNING *`,
      [caseFileId, req.params.id]
    );

    if (rows.length === 0) throw new NotFoundError('Notification');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// GET /api/notifications/:id/attachments
router.get('/:id/attachments', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      'SELECT * FROM attachments WHERE notification_id = $1 ORDER BY created_at',
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
