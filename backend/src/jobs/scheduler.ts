import cron from 'node-cron';
import { query } from '../db/pool';
import { enqueueEmailPoll } from './queue';
import { logger } from '../config/logger';

export function startScheduler() {
  // Poll emails every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    logger.info('Running scheduled email poll');
    try {
      const { rows: configs } = await query(
        'SELECT DISTINCT department_id FROM imap_configs WHERE is_active = true'
      );

      for (const config of configs) {
        await enqueueEmailPoll(config.department_id);
      }

      logger.info(`Queued email polls for ${configs.length} departments`);
    } catch (err) {
      logger.error('Error in email poll scheduler', err);
    }
  });

  // Sync case files from Google Sheets every hour
  cron.schedule('0 * * * *', async () => {
    logger.info('Running scheduled case file sync');
    try {
      const { rows: configs } = await query(
        'SELECT DISTINCT department_id FROM google_sheet_configs'
      );

      const { syncCaseFilesFromSheet } = await import('../services/matching/matchingService');

      for (const config of configs) {
        try {
          await syncCaseFilesFromSheet(config.department_id);
        } catch (err) {
          logger.error(`Error syncing case files for department ${config.department_id}`, err);
        }
      }
    } catch (err) {
      logger.error('Error in case file sync scheduler', err);
    }
  });

  logger.info('Scheduler started');
}
