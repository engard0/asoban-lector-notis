import { Queue, Worker, Job } from 'bullmq';
import { config } from '../config';
import { logger } from '../config/logger';

const redisEnabled = config.redis.enabled && config.redis.url;

const connection = redisEnabled
  ? {
      host: new URL(config.redis.url!).hostname || 'localhost',
      port: parseInt(new URL(config.redis.url!).port || '6379', 10),
    }
  : null;

// Queues (only when Redis enabled)
const emailPollQueue = connection ? new Queue('email-poll', { connection }) : null;
const extractionQueue = connection ? new Queue('extraction', { connection }) : null;
const matchingQueue = connection ? new Queue('matching', { connection }) : null;
const fileUploadQueue = connection ? new Queue('file-upload', { connection }) : null;

function noOpWorker() {
  return {
    close: () => Promise.resolve(),
  };
}

export async function enqueueEmailPoll(departmentId: string) {
  if (!emailPollQueue) {
    logger.debug('Redis disabled; skipping enqueueEmailPoll');
    return;
  }
  await emailPollQueue.add('poll', { departmentId }, {
    removeOnComplete: 100,
    removeOnFail: 50,
  });
}

export async function enqueueExtraction(notificationId: string) {
  if (!extractionQueue) return;
  await extractionQueue.add('extract', { notificationId }, {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  });
}

export async function enqueueMatching(notificationId: string) {
  if (!matchingQueue) return;
  await matchingQueue.add('match', { notificationId }, {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  });
}

export async function enqueueFileUpload(notificationId: string) {
  if (!fileUploadQueue) return;
  await fileUploadQueue.add('upload', { notificationId }, {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: { type: 'exponential', delay: 10000 },
  });
}

export function createWorkers(): {
  emailWorker: Worker | ReturnType<typeof noOpWorker>;
  extractionWorker: Worker | ReturnType<typeof noOpWorker>;
  matchingWorker: Worker | ReturnType<typeof noOpWorker>;
  fileUploadWorker: Worker | ReturnType<typeof noOpWorker>;
} {
  if (!connection) {
    logger.info('Redis disabled; workers not started (enqueue calls are no-ops)');
    return {
      emailWorker: noOpWorker(),
      extractionWorker: noOpWorker(),
      matchingWorker: noOpWorker(),
      fileUploadWorker: noOpWorker(),
    };
  }

  const emailWorker = new Worker('email-poll', async (job: Job) => {
    const { departmentId } = job.data;
    logger.info(`Processing email poll for department ${departmentId}`);

    const { pollDepartmentEmails, saveNotification } = await import('../services/email/imapService');

    const emails = await pollDepartmentEmails(departmentId);
    logger.info(`Fetched ${emails.length} emails for department ${departmentId}`);

    for (const email of emails) {
      try {
        const fs = await import('fs');
        const path = await import('path');
        const attachmentDir = `/data/attachments/${departmentId}`;
        fs.mkdirSync(attachmentDir, { recursive: true });

        for (const attachment of email.attachments) {
          const filename = `${Date.now()}_${attachment.filename}`;
          const filepath = path.join(attachmentDir, filename);
          fs.writeFileSync(filepath, attachment.content);
          attachment.filename = filename;
        }

        const notificationId = await saveNotification(departmentId, email);
        logger.info(`Saved notification ${notificationId}`);

        await enqueueExtraction(notificationId);
      } catch (err) {
        logger.error(`Error processing email ${email.messageId}`, err);
      }
    }
  }, { connection, concurrency: 2 });

  const extractionWorker = new Worker('extraction', async (job: Job) => {
    const { notificationId } = job.data;
    logger.info(`Processing extraction for notification ${notificationId}`);

    const { processNotificationExtraction } = await import('../services/extraction/extractionService');
    const result = await processNotificationExtraction(notificationId);

    logger.info(`Extraction complete for ${notificationId}`, {
      caseNumber: result.fields.caseNumber,
      courtType: result.fields.courtType,
      flagForReview: result.flagForReview,
    });

    await enqueueMatching(notificationId);
  }, { connection, concurrency: 3 });

  const matchingWorker = new Worker('matching', async (job: Job) => {
    const { notificationId } = job.data;
    logger.info(`Processing matching for notification ${notificationId}`);

    const { matchNotification } = await import('../services/matching/matchingService');
    const matches = await matchNotification(notificationId);

    if (matches && matches.length === 1 && matches[0].matchType === 'exact') {
      logger.info(`Exact match found for ${notificationId}: ${matches[0].caseNumber}`);
      await enqueueFileUpload(notificationId);
    } else if (matches && matches.length > 0) {
      logger.info(`Fuzzy matches found for ${notificationId}: ${matches.length} results`);
      if (matches.length === 1) {
        await enqueueFileUpload(notificationId);
      }
    } else {
      logger.info(`No match found for ${notificationId}`);
    }
  }, { connection, concurrency: 3 });

  const fileUploadWorker = new Worker('file-upload', async (job: Job) => {
    const { notificationId } = job.data;
    logger.info(`Processing file upload for notification ${notificationId}`);

    const { uploadNotificationFiles } = await import('../services/fileManagement/driveService');
    await uploadNotificationFiles(notificationId);

    logger.info(`File upload complete for ${notificationId}`);
  }, { connection, concurrency: 2 });

  [emailWorker, extractionWorker, matchingWorker, fileUploadWorker].forEach(worker => {
    worker.on('failed', (job, err) => {
      logger.error(`Job ${job?.id} in ${worker.name} failed`, { error: err.message });
    });
    worker.on('completed', (job) => {
      logger.debug(`Job ${job.id} in ${worker.name} completed`);
    });
  });

  return { emailWorker, extractionWorker, matchingWorker, fileUploadWorker };
}
