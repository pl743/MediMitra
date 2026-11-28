import { AuditLog } from '../models/AuditLog.js';
import { logger } from './logger.js';

export async function writeAuditLog(req, entry) {
  return AuditLog.create({
    actorId: req?.user?.id,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    metadata: entry.metadata,
    ipAddress: req?.ip,
    userAgent: req?.get?.('user-agent'),
    success: entry.success ?? true,
    failureReason: entry.failureReason,
  });
}

export async function safeWriteAuditLog(req, entry) {
  try {
    return await writeAuditLog(req, entry);
  } catch (error) {
    logger.error(
      { error: error.message, action: entry.action, resourceType: entry.resourceType },
      'Operation succeeded, but audit log entry could not be recorded'
    );
    return null;
  }
}
