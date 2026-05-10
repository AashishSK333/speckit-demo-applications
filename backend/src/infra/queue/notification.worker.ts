import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import nodemailer from 'nodemailer';
import { config } from '../../config/index.js';
import { logger } from '../../config/logger.js';
import type { NotificationPayload } from '../../domain/notification/notification.service.js';

const TEMPLATES: Record<string, (p: NotificationPayload) => { subject: string; text: string }> = {
  LEAVE_SUBMITTED: (p) => ({
    subject: `Leave Request: ${p.employeeName} — ${p.leaveType}`,
    text: `${p.employeeName} has submitted a ${p.leaveType} request from ${p.startDate} to ${p.endDate}. Please review it.`,
  }),
  LEAVE_APPROVED: (p) => ({
    subject: `Your leave request has been approved`,
    text: `Your ${p.leaveType} request from ${p.startDate} to ${p.endDate} was approved.\n\nManager comment: ${p.managerComment ?? '—'}`,
  }),
  LEAVE_REJECTED: (p) => ({
    subject: `Your leave request has been rejected`,
    text: `Your ${p.leaveType} request from ${p.startDate} to ${p.endDate} was rejected.\n\nManager comment: ${p.managerComment ?? '—'}`,
  }),
  LEAVE_CANCELLED: (p) => ({
    subject: `Leave request cancelled: ${p.employeeName}`,
    text: `${p.employeeName} has cancelled their ${p.leaveType} request (${p.startDate} to ${p.endDate}).`,
  }),
};

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  auth: { user: config.smtp.user, pass: config.smtp.pass },
});

async function processJob(job: Job<NotificationPayload>): Promise<void> {
  const payload = job.data;
  const template = TEMPLATES[payload.event];
  if (!template) throw new Error(`Unknown notification event: ${payload.event}`);

  const { subject, text } = template(payload);
  const to = payload.event === 'LEAVE_SUBMITTED' || payload.event === 'LEAVE_CANCELLED'
    ? payload.managerEmail
    : payload.employeeEmail;

  await transporter.sendMail({ from: config.smtp.from, to, subject, text });
  logger.info({ jobId: job.id, event: payload.event, to }, 'Notification sent');
}

export function startNotificationWorker(): Worker {
  const redis = new Redis(config.redis.url, { maxRetriesPerRequest: null });
  const worker = new Worker('notifications', processJob, { connection: redis });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Notification job failed');
  });

  return worker;
}
