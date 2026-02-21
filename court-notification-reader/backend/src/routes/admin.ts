import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import bcrypt from 'bcrypt';
import { query } from '../db/pool';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { encrypt } from '../utils/encryption';
import { NotFoundError } from '../utils/errors';

const router = Router();

// --- IMAP Config ---
const imapConfigSchema = Joi.object({
  department_id: Joi.string().uuid().required(),
  host: Joi.string().required(),
  port: Joi.number().integer().default(993),
  secure: Joi.boolean().default(true),
  username: Joi.string().required(),
  password: Joi.string().required(),
  poll_interval: Joi.number().integer().default(300000),
  search_criteria: Joi.string().default('UNSEEN'),
});

router.post('/imap-config', authenticate, authorize('admin'), validate(imapConfigSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { department_id, host, port, secure, username, password, poll_interval, search_criteria } = req.body;
    const encryptedPassword = encrypt(password);

    const { rows } = await query(
      `INSERT INTO imap_configs (department_id, host, port, secure, username, encrypted_password, poll_interval, search_criteria)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (department_id) DO UPDATE SET
         host = EXCLUDED.host, port = EXCLUDED.port, secure = EXCLUDED.secure,
         username = EXCLUDED.username, encrypted_password = EXCLUDED.encrypted_password,
         poll_interval = EXCLUDED.poll_interval, search_criteria = EXCLUDED.search_criteria
       RETURNING id, department_id, host, port, secure, username, poll_interval, search_criteria`,
      [department_id, host, port, secure, username, encryptedPassword, poll_interval, search_criteria]
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Google Sheet Config ---
const sheetConfigSchema = Joi.object({
  department_id: Joi.string().uuid().required(),
  spreadsheet_id: Joi.string().required(),
  sheet_name: Joi.string().required(),
  range_address: Joi.string().default('A:Z'),
  credentials_json: Joi.string(),
});

router.post('/sheet-config', authenticate, authorize('admin'), validate(sheetConfigSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { department_id, spreadsheet_id, sheet_name, range_address, credentials_json } = req.body;

    const { rows } = await query(
      `INSERT INTO google_sheet_configs (department_id, spreadsheet_id, sheet_name, range_address, credentials_json)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (department_id) DO UPDATE SET
         spreadsheet_id = EXCLUDED.spreadsheet_id, sheet_name = EXCLUDED.sheet_name,
         range_address = EXCLUDED.range_address, credentials_json = EXCLUDED.credentials_json
       RETURNING id, department_id, spreadsheet_id, sheet_name, range_address`,
      [department_id, spreadsheet_id, sheet_name, range_address, credentials_json]
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Google Drive Config ---
const driveConfigSchema = Joi.object({
  department_id: Joi.string().uuid().required(),
  root_folder_id: Joi.string().required(),
  credentials_json: Joi.string(),
});

router.post('/drive-config', authenticate, authorize('admin'), validate(driveConfigSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { department_id, root_folder_id, credentials_json } = req.body;

    const { rows } = await query(
      `INSERT INTO google_drive_configs (department_id, root_folder_id, credentials_json)
       VALUES ($1, $2, $3)
       ON CONFLICT (department_id) DO UPDATE SET
         root_folder_id = EXCLUDED.root_folder_id, credentials_json = EXCLUDED.credentials_json
       RETURNING id, department_id, root_folder_id`,
      [department_id, root_folder_id, credentials_json]
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- User Management ---
const createUserSchema = Joi.object({
  email: Joi.string().email().required(),
  name: Joi.string().required(),
  password: Joi.string().min(6).required(),
  role: Joi.string().valid('admin', 'lawyer', 'viewer').default('lawyer'),
  department_ids: Joi.array().items(Joi.string().uuid()).default([]),
});

router.get('/users', authenticate, authorize('admin'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      'SELECT id, email, name, role, department_ids, is_active, last_login, created_at FROM users ORDER BY name'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/users', authenticate, authorize('admin'), validate(createUserSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, name, password, role, department_ids } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);

    const { rows } = await query(
      `INSERT INTO users (email, name, password_hash, role, department_ids)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, name, role, department_ids, is_active, created_at`,
      [email, name, passwordHash, role, department_ids]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Trigger Manual Sync ---
router.post('/sync-cases/:departmentId', authenticate, authorize('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { syncCaseFilesFromSheet } = await import('../services/matching/matchingService');
    const count = await syncCaseFilesFromSheet(req.params.departmentId);
    res.json({ success: true, data: { syncedCount: count } });
  } catch (err) {
    next(err);
  }
});

export default router;
