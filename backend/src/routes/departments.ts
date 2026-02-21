import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { query } from '../db/pool';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { NotFoundError } from '../utils/errors';

const router = Router();

const createSchema = Joi.object({
  name: Joi.string().max(255).required(),
  code: Joi.string().max(50).uppercase().required(),
});

const updateSchema = Joi.object({
  name: Joi.string().max(255),
  is_active: Joi.boolean(),
});

// GET /api/departments
router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    let result;

    if (user.role === 'admin') {
      result = await query('SELECT * FROM departments ORDER BY name');
    } else {
      result = await query(
        'SELECT * FROM departments WHERE id = ANY($1) AND is_active = true ORDER BY name',
        [user.departmentIds]
      );
    }

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/departments/:id
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query('SELECT * FROM departments WHERE id = $1', [req.params.id]);
    if (rows.length === 0) throw new NotFoundError('Department');

    // Include IMAP and Google configs for admin
    let imapConfig = null;
    let sheetConfig = null;
    let driveConfig = null;

    if (req.user!.role === 'admin') {
      const imap = await query('SELECT id, host, port, secure, username, poll_interval, last_poll_at, is_active FROM imap_configs WHERE department_id = $1', [req.params.id]);
      imapConfig = imap.rows[0] || null;

      const sheet = await query('SELECT id, spreadsheet_id, sheet_name, range_address FROM google_sheet_configs WHERE department_id = $1', [req.params.id]);
      sheetConfig = sheet.rows[0] || null;

      const drive = await query('SELECT id, root_folder_id FROM google_drive_configs WHERE department_id = $1', [req.params.id]);
      driveConfig = drive.rows[0] || null;
    }

    res.json({
      success: true,
      data: {
        ...rows[0],
        imapConfig,
        sheetConfig,
        driveConfig,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/departments
router.post('/', authenticate, authorize('admin'), validate(createSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, code } = req.body;
    const { rows } = await query(
      'INSERT INTO departments (name, code) VALUES ($1, $2) RETURNING *',
      [name, code]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// PUT /api/departments/:id
router.put('/:id', authenticate, authorize('admin'), validate(updateSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (req.body.name !== undefined) {
      updates.push(`name = $${idx++}`);
      values.push(req.body.name);
    }
    if (req.body.is_active !== undefined) {
      updates.push(`is_active = $${idx++}`);
      values.push(req.body.is_active);
    }

    if (updates.length === 0) {
      return res.json({ success: true, data: null });
    }

    values.push(req.params.id);
    const { rows } = await query(
      `UPDATE departments SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (rows.length === 0) throw new NotFoundError('Department');
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
