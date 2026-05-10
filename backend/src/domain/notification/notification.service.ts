import { Queue } from 'bullmq';
import { config } from '../../config/index.js';
import Redis from 'ioredis';

export type NotificationEvent =
  | 'LEAVE_SUBMITTED'
  | 'LEAVE_APPROVED'
  | 'LEAVE_REJECTED'
  | 'LEAVE_CANCELLED';

export interface NotificationPayload {
  event: NotificationEvent;
  requestId: string;
  employeeEmail: string;
  employeeName: string;
  managerEmail: string;
  managerName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  managerComment?: string;
}

let notificationQueue: Queue | null = null;

function getQueue(): Queue {
  if (!notificationQueue) {
    const redis = new Redis(config.redis.url, { maxRetriesPerRequest: null });
    notificationQueue = new Queue('notifications', { connection: redis });
  }
  return notificationQueue;
}

export async function enqueueNotification(payload: NotificationPayload): Promise<void> {
  const queue = getQueue();
  const jobId = `${payload.requestId}:${payload.event}`;
  await queue.add('send-notification', payload, {
    jobId,
    attempts: 5,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}
