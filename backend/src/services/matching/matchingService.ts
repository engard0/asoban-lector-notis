import Fuse from 'fuse.js';
import { google } from 'googleapis';
import { query } from '../../db/pool';
import { logger } from '../../config/logger';

interface CaseFileRow {
  id: string;
  case_number: string;
  case_name: string;
  court_type: string;
  judicial_district: string;
  proceeding_type: string;
  drive_folder_id: string;
}

interface MatchResult {
  caseFileId: string;
  caseNumber: string;
  caseName: string;
  score: number;
  matchType: 'exact' | 'fuzzy';
}

interface SheetRow {
  caseNumber: string;
  caseName: string;
  courtType: string;
  judicialDistrict: string;
  proceedingType: string;
  clientName: string;
  folderLink: string;
  status: string;
}

// Sync case files from Google Sheets into the database
export async function syncCaseFilesFromSheet(departmentId: string): Promise<number> {
  const { rows: configs } = await query(
    'SELECT * FROM google_sheet_configs WHERE department_id = $1',
    [departmentId]
  );

  if (configs.length === 0) {
    logger.warn(`No Google Sheet config for department ${departmentId}`);
    return 0;
  }

  const cfg = configs[0];

  try {
    let auth;
    if (cfg.credentials_json) {
      const credentials = JSON.parse(cfg.credentials_json);
      auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      });
    } else {
      auth = new google.auth.GoogleAuth({
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      });
    }

    const sheets = google.sheets({ version: 'v4', auth });
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: cfg.spreadsheet_id,
      range: `${cfg.sheet_name}!${cfg.range_address}`,
    });

    const rows = response.data.values;
    if (!rows || rows.length < 2) {
      logger.warn('No data found in Google Sheet');
      return 0;
    }

    // Skip header row
    let syncCount = 0;
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row[0]) continue; // Skip empty rows

      const caseNumber = (row[0] || '').toString().trim();
      const caseName = (row[1] || '').toString().trim();
      const courtType = (row[2] || '').toString().trim();
      const judicialDistrict = (row[3] || '').toString().trim();
      const proceedingType = (row[4] || '').toString().trim();
      const clientName = (row[5] || '').toString().trim();
      const folderLink = (row[6] || '').toString().trim();

      // Extract folder ID from Google Drive link
      let driveFolderId = '';
      const folderMatch = folderLink.match(/folders\/([a-zA-Z0-9_-]+)/);
      if (folderMatch) {
        driveFolderId = folderMatch[1];
      }

      await query(
        `INSERT INTO case_files (department_id, case_number, case_name, court_type, judicial_district, proceeding_type, drive_folder_id, client_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (department_id, case_number) DO UPDATE SET
           case_name = EXCLUDED.case_name,
           court_type = EXCLUDED.court_type,
           judicial_district = EXCLUDED.judicial_district,
           proceeding_type = EXCLUDED.proceeding_type,
           drive_folder_id = EXCLUDED.drive_folder_id,
           client_name = EXCLUDED.client_name`,
        [departmentId, caseNumber, caseName, courtType, judicialDistrict, proceedingType, driveFolderId, clientName]
      );
      syncCount++;
    }

    logger.info(`Synced ${syncCount} case files for department ${departmentId}`);
    return syncCount;
  } catch (err) {
    logger.error('Error syncing case files from Google Sheets', err);
    throw err;
  }
}

// Match a notification to a case file
export async function matchNotification(notificationId: string): Promise<MatchResult[] | null> {
  const { rows: notifications } = await query(
    `SELECT id, department_id, extracted_case_number, extracted_court_type,
            extracted_judicial_district, extracted_proceeding_type
     FROM notifications WHERE id = $1`,
    [notificationId]
  );

  if (notifications.length === 0) {
    throw new Error(`Notification ${notificationId} not found`);
  }

  const notification = notifications[0];
  const departmentId = notification.department_id;
  const extractedCaseNum = notification.extracted_case_number;

  if (!extractedCaseNum) {
    await query(
      "UPDATE notifications SET match_status = 'unmatched' WHERE id = $1",
      [notificationId]
    );
    return null;
  }

  // Get all case files for this department
  const { rows: caseFiles } = await query(
    'SELECT id, case_number, case_name, court_type, judicial_district, proceeding_type, drive_folder_id FROM case_files WHERE department_id = $1',
    [departmentId]
  );

  if (caseFiles.length === 0) {
    await query(
      "UPDATE notifications SET match_status = 'unmatched' WHERE id = $1",
      [notificationId]
    );
    return null;
  }

  // Step 1: Try exact match
  const normalizedExtracted = extractedCaseNum.replace(/\s+/g, '').toLowerCase();
  const exactMatch = caseFiles.find(
    (cf: CaseFileRow) => cf.case_number.replace(/\s+/g, '').toLowerCase() === normalizedExtracted
  );

  if (exactMatch) {
    await query(
      "UPDATE notifications SET case_file_id = $1, match_status = 'matched' WHERE id = $2",
      [exactMatch.id, notificationId]
    );
    return [{
      caseFileId: exactMatch.id,
      caseNumber: exactMatch.case_number,
      caseName: exactMatch.case_name,
      score: 1.0,
      matchType: 'exact',
    }];
  }

  // Step 2: Fuzzy match
  const fuse = new Fuse(caseFiles, {
    keys: ['case_number'],
    threshold: 0.15, // lower = stricter (1 - 0.85 threshold)
    includeScore: true,
    minMatchCharLength: 3,
  });

  const fuzzyResults = fuse.search(extractedCaseNum);
  const goodMatches = fuzzyResults
    .filter(r => (r.score || 1) < 0.15)
    .map(r => ({
      caseFileId: r.item.id,
      caseNumber: r.item.case_number,
      caseName: r.item.case_name,
      score: 1 - (r.score || 0),
      matchType: 'fuzzy' as const,
    }));

  if (goodMatches.length === 1) {
    await query(
      "UPDATE notifications SET case_file_id = $1, match_status = 'matched' WHERE id = $2",
      [goodMatches[0].caseFileId, notificationId]
    );
    return goodMatches;
  }

  if (goodMatches.length > 1) {
    await query(
      "UPDATE notifications SET match_status = 'ambiguous' WHERE id = $1",
      [notificationId]
    );
    return goodMatches;
  }

  // No match found
  await query(
    "UPDATE notifications SET match_status = 'unmatched' WHERE id = $1",
    [notificationId]
  );
  return null;
}
