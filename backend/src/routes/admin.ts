import { Router, Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import bcrypt from 'bcrypt';
import { getSupabase, assertNoError } from '../db/supabase';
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
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('imap_configs')
      .upsert(
        {
          department_id,
          host,
          port,
          secure,
          username,
          encrypted_password: encryptedPassword,
          poll_interval,
          search_criteria,
        },
        { onConflict: 'department_id' }
      )
      .select('id, department_id, host, port, secure, username, poll_interval, search_criteria')
      .single();

    assertNoError(error, 'imap-config upsert');
    res.json({ success: true, data });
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
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('google_sheet_configs')
      .upsert(
        { department_id, spreadsheet_id, sheet_name, range_address, credentials_json },
        { onConflict: 'department_id' }
      )
      .select('id, department_id, spreadsheet_id, sheet_name, range_address')
      .single();

    assertNoError(error, 'sheet-config upsert');
    res.json({ success: true, data });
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
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('google_drive_configs')
      .upsert(
        { department_id, root_folder_id, credentials_json },
        { onConflict: 'department_id' }
      )
      .select('id, department_id, root_folder_id')
      .single();

    assertNoError(error, 'drive-config upsert');
    res.json({ success: true, data });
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
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('users')
      .select('id, email, name, role, department_ids, is_active, last_login, created_at')
      .order('name');
    assertNoError(error, 'admin users list');
    res.json({ success: true, data: data || [] });
  } catch (err) {
    next(err);
  }
});

router.post('/users', authenticate, authorize('admin'), validate(createUserSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, name, password, role, department_ids } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('users')
      .insert({ email, name, password_hash: passwordHash, role, department_ids: department_ids || [] })
      .select('id, email, name, role, department_ids, is_active, created_at')
      .single();

    assertNoError(error, 'admin create user');
    res.status(201).json({ success: true, data });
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
