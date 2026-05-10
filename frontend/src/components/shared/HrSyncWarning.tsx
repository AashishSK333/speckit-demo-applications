interface Props {
  hrSyncAt: string | null;
}

export function HrSyncWarning({ hrSyncAt }: Props) {
  if (!hrSyncAt) return null;

  const staleThresholdMs = 30 * 60 * 1000;
  const isStale = Date.now() - new Date(hrSyncAt).getTime() > staleThresholdMs;

  if (!isStale) return null;

  return (
    <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', borderRadius: 6, padding: '8px 16px', marginBottom: 12 }}>
      ⚠️ HR system data may be outdated. Manager relationships shown may not reflect recent org changes.
    </div>
  );
}
