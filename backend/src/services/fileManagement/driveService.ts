import { google, drive_v3 } from 'googleapis';
import { Readable } from 'stream';
import { query } from '../../db/pool';
import { logger } from '../../config/logger';

async function getDriveClient(departmentId: string): Promise<drive_v3.Drive> {
  const { rows } = await query(
    'SELECT credentials_json FROM google_drive_configs WHERE department_id = $1',
    [departmentId]
  );

  let auth;
  if (rows.length > 0 && rows[0].credentials_json) {
    const credentials = JSON.parse(rows[0].credentials_json);
    auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/drive'],
    });
  } else {
    auth = new google.auth.GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/drive'],
    });
  }

  return google.drive({ version: 'v3', auth });
}

async function findOrCreateFolder(drive: drive_v3.Drive, parentId: string, folderName: string): Promise<string> {
  // Search for existing folder
  const response = await drive.files.list({
    q: `name='${folderName}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id, name)',
  });

  if (response.data.files && response.data.files.length > 0) {
    return response.data.files[0].id!;
  }

  // Create folder
  const createResponse = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    },
    fields: 'id',
  });

  return createResponse.data.id!;
}

function generateFilename(caseNumber: string, notificationType: string, date: Date, sequence: number): string {
  const sanitized = caseNumber.replace(/[\/\\]/g, '_');
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const seqStr = sequence.toString().padStart(3, '0');
  const typeStr = notificationType.replace(/\s+/g, '_');
  return `${sanitized}_${typeStr}_${dateStr}_${seqStr}.pdf`;
}

export async function uploadNotificationFiles(notificationId: string): Promise<void> {
  const { rows: notifications } = await query(
    `SELECT n.*, cf.case_number, cf.case_name, cf.drive_folder_id
     FROM notifications n
     LEFT JOIN case_files cf ON n.case_file_id = cf.id
     WHERE n.id = $1 AND n.match_status = 'matched'`,
    [notificationId]
  );

  if (notifications.length === 0) {
    logger.warn(`Notification ${notificationId} not matched or not found`);
    return;
  }

  const notification = notifications[0];
  if (!notification.drive_folder_id) {
    logger.warn(`No Drive folder configured for case ${notification.case_number}`);
    return;
  }

  const drive = await getDriveClient(notification.department_id);

  // Ensure "Notificaciones" folder exists
  const notificationsFolderId = await findOrCreateFolder(
    drive,
    notification.drive_folder_id,
    'Notificaciones'
  );

  // Get attachments
  const { rows: attachments } = await query(
    'SELECT * FROM attachments WHERE notification_id = $1',
    [notificationId]
  );

  const receivedDate = new Date(notification.received_at);
  const notificationType = notification.notification_types?.[0] || 'Notificacion';

  for (let i = 0; i < attachments.length; i++) {
    const attachment = attachments[i];
    const filename = generateFilename(
      notification.case_number,
      notificationType,
      receivedDate,
      i + 1
    );

    let retries = 3;
    while (retries > 0) {
      try {
        // Read file from local storage
        const fs = await import('fs');
        if (!attachment.stored_path || !fs.existsSync(attachment.stored_path)) {
          logger.warn(`File not found at ${attachment.stored_path}`);
          break;
        }

        const fileContent = fs.readFileSync(attachment.stored_path);
        const stream = new Readable();
        stream.push(fileContent);
        stream.push(null);

        const uploadResponse = await drive.files.create({
          requestBody: {
            name: filename,
            parents: [notificationsFolderId],
          },
          media: {
            mimeType: 'application/pdf',
            body: stream,
          },
          fields: 'id, webViewLink',
        });

        // Verify upload
        const fileId = uploadResponse.data.id!;
        const verifyResponse = await drive.files.get({ fileId, fields: 'id, size' });

        if (verifyResponse.data.id) {
          await query(
            `UPDATE attachments SET
              drive_file_id = $1,
              drive_web_view_link = $2,
              drive_folder_id = $3,
              stored_filename = $4
            WHERE id = $5`,
            [fileId, uploadResponse.data.webViewLink, notificationsFolderId, filename, attachment.id]
          );

          logger.info(`Uploaded ${filename} to Drive (${fileId})`);
          break; // Success, exit retry loop
        }
      } catch (err) {
        retries--;
        logger.error(`Upload failed for ${filename}, retries left: ${retries}`, err);
        if (retries === 0) {
          await query(
            "UPDATE notifications SET status = 'failed', error_message = $1 WHERE id = $2",
            [`Failed to upload ${filename}: ${(err as Error).message}`, notificationId]
          );
        }
      }
    }
  }
}
