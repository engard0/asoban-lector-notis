import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import { query } from '../../db/pool';
import { decrypt } from '../../utils/encryption';
import { logger } from '../../config/logger';

interface IMAPConfig {
  id: string;
  department_id: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  encrypted_password: string;
  poll_interval: number;
  search_criteria: string;
  last_poll_at: string | null;
}

interface FetchedEmail {
  messageId: string;
  subject: string;
  from: string;
  date: Date;
  body: string;
  htmlBody: string;
  attachments: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
    size: number;
  }>;
}

function connectImap(cfg: IMAPConfig): Promise<Imap> {
  return new Promise((resolve, reject) => {
    const password = decrypt(cfg.encrypted_password);
    const imap = new Imap({
      user: cfg.username,
      password,
      host: cfg.host,
      port: cfg.port,
      tls: cfg.secure,
      tlsOptions: { rejectUnauthorized: false },
      authTimeout: 10000,
      connTimeout: 30000,
    });

    imap.once('ready', () => resolve(imap));
    imap.once('error', (err: Error) => reject(err));
    imap.connect();
  });
}

function openInbox(imap: Imap): Promise<Imap.Box> {
  return new Promise((resolve, reject) => {
    imap.openBox('INBOX', false, (err, box) => {
      if (err) reject(err);
      else resolve(box);
    });
  });
}

function searchEmails(imap: Imap, criteria: any[]): Promise<number[]> {
  return new Promise((resolve, reject) => {
    imap.search(criteria, (err, results) => {
      if (err) reject(err);
      else resolve(results || []);
    });
  });
}

function fetchEmail(imap: Imap, uid: number): Promise<ParsedMail> {
  return new Promise((resolve, reject) => {
    const fetch = imap.fetch([uid], {
      bodies: '',
      struct: true,
      markSeen: true,
    });

    fetch.on('message', (msg) => {
      let buffer = '';
      msg.on('body', (stream) => {
        stream.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf8');
        });
      });
      msg.once('end', () => {
        simpleParser(buffer)
          .then(resolve)
          .catch(reject);
      });
    });

    fetch.once('error', reject);
  });
}

export async function pollDepartmentEmails(departmentId: string): Promise<FetchedEmail[]> {
  const { rows } = await query(
    'SELECT * FROM imap_configs WHERE department_id = $1 AND is_active = true',
    [departmentId]
  );

  if (rows.length === 0) {
    logger.warn(`No active IMAP config for department ${departmentId}`);
    return [];
  }

  const cfg: IMAPConfig = rows[0];
  const fetchedEmails: FetchedEmail[] = [];

  let imap: Imap | null = null;
  try {
    imap = await connectImap(cfg);
    await openInbox(imap);

    // Build search criteria
    const criteria: any[] = ['UNSEEN'];
    if (cfg.last_poll_at) {
      const since = new Date(cfg.last_poll_at);
      criteria.push(['SINCE', since]);
    }

    const uids = await searchEmails(imap, criteria);
    logger.info(`Found ${uids.length} new emails for department ${departmentId}`);

    for (const uid of uids) {
      try {
        // Check deduplication
        const parsed = await fetchEmail(imap, uid);
        const messageId = parsed.messageId || `uid-${uid}-${Date.now()}`;

        const { rows: existing } = await query(
          'SELECT id FROM processed_emails WHERE department_id = $1 AND message_id = $2',
          [departmentId, messageId]
        );

        if (existing.length > 0) {
          logger.debug(`Email ${messageId} already processed, skipping`);
          continue;
        }

        const attachments = (parsed.attachments || [])
          .filter(a => a.contentType === 'application/pdf' || a.filename?.toLowerCase().endsWith('.pdf'))
          .map(a => ({
            filename: a.filename || 'attachment.pdf',
            content: a.content,
            contentType: a.contentType,
            size: a.size,
          }));

        if (attachments.length === 0) {
          logger.debug(`Email ${messageId} has no PDF attachments, skipping`);
          continue;
        }

        fetchedEmails.push({
          messageId,
          subject: parsed.subject || '(sin asunto)',
          from: parsed.from?.text || '',
          date: parsed.date || new Date(),
          body: parsed.text || '',
          htmlBody: parsed.html || '',
          attachments,
        });
      } catch (err) {
        logger.error(`Error fetching email UID ${uid}`, err);
      }
    }

    // Update last poll time
    await query('UPDATE imap_configs SET last_poll_at = NOW() WHERE id = $1', [cfg.id]);
  } finally {
    if (imap) {
      imap.end();
    }
  }

  return fetchedEmails;
}

export async function saveNotification(departmentId: string, email: FetchedEmail): Promise<string> {
  const client = await (await import('../../db/pool')).getClient();
  try {
    await client.query('BEGIN');

    // Save notification
    const { rows } = await client.query(
      `INSERT INTO notifications (department_id, message_id, subject, email_body, email_from, received_at, date_of_receipt, status)
       VALUES ($1, $2, $3, $4, $5, $6, $6, 'new')
       RETURNING id`,
      [departmentId, email.messageId, email.subject, email.body, email.from, email.date]
    );

    const notificationId = rows[0].id;

    // Save attachments
    for (const attachment of email.attachments) {
      const storedFilename = `${notificationId}_${attachment.filename}`;
      const storedPath = `/data/attachments/${departmentId}/${storedFilename}`;

      await client.query(
        `INSERT INTO attachments (notification_id, original_filename, stored_filename, stored_path, file_extension, mime_type, file_size)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          notificationId,
          attachment.filename,
          storedFilename,
          storedPath,
          attachment.filename.split('.').pop() || 'pdf',
          attachment.contentType,
          attachment.size,
        ]
      );
    }

    // Mark email as processed (deduplication)
    await client.query(
      'INSERT INTO processed_emails (department_id, message_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [departmentId, email.messageId]
    );

    await client.query('COMMIT');
    return notificationId;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
