import crypto from 'node:crypto';
import { PrismaClient } from '../../infra/db/generated/index.js';
import { config } from '../../config/index.js';

interface WriteEventArgs {
  prisma: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;
  entityType: string;
  entityId: string;
  oldState: string | null;
  newState: string;
  actorUserId: string;
  ipAddress: string;
  traceId: string;
}

// Derive a per-user HMAC key via HKDF so that each user's actor_token uses a unique
// subkey — revoking GDPR erasure just requires deleting that user's vault key.
function getActorToken(userId: string): string {
  const derivedKey = crypto.hkdfSync(
    'sha256',
    Buffer.from(config.audit.hmacMasterKey, 'utf8'),
    Buffer.from(config.audit.hmacKeyVaultPath, 'utf8'),
    Buffer.from(userId, 'utf8'),
    32,
  );
  return crypto.createHmac('sha256', derivedKey).update(userId).digest('hex');
}

export async function writeAuditEvent(args: WriteEventArgs): Promise<void> {
  const { prisma, entityType, entityId, oldState, newState, actorUserId, ipAddress, traceId } = args;

  const actorToken = getActorToken(actorUserId);

  await (prisma as PrismaClient).$executeRaw`
    INSERT INTO audit.audit_events
      (id, entity_type, entity_id, old_state, new_state, actor_token, ip_address, trace_id, occurred_at)
    VALUES
      (gen_random_uuid(), ${entityType}, ${entityId}::uuid, ${oldState}, ${newState}, ${actorToken}, ${ipAddress}::inet, ${traceId}, NOW())
  `;
}
