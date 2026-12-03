const DEFAULT_MONITOR_BASE_URL =
  'https://ais-pre-f2nkxh4jwzzwsvw3iinwko-159566478505.europe-west3.run.app';
const DEFAULT_SERVICE_ID = 'space-pizza';

let hasSentHitThisLoad = false;

function resolveHitEndpoint(): string {
  const envUrl = import.meta.env.VITE_MONITOR_URL as string | undefined;
  const trimmed =
    envUrl && envUrl.trim().length > 0 ? envUrl.trim() : DEFAULT_MONITOR_BASE_URL;
  const normalized = trimmed.replace(/\/+$/, '');
  if (/\/api\/hit$/i.test(normalized)) {
    return normalized;
  }
  return `${normalized}/api/hit`;
}

function resolveServiceId(): string {
  const envId = import.meta.env.VITE_MONITOR_SERVICE_ID as string | undefined;
  return envId && envId.trim().length > 0 ? envId.trim() : DEFAULT_SERVICE_ID;
}

/**
 * Passive, non-blocking hit telemetry for the Syn-Labs Monitor.
 * Guarded by a module-level flag so React StrictMode and re-renders only fire once per page load.
 */
export function sendSynLabsWakeBeacon(): void {
  if (typeof window === 'undefined' || hasSentHitThisLoad) return;
  hasSentHitThisLoad = true;

  const endpoint = resolveHitEndpoint();
  const id = resolveServiceId();

  void fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id,
      event: 'hit',
    }),
    keepalive: true,
  })
    .then(async (res) => {
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.warn(
          `[Syn-Labs Monitor] POST ${endpoint} failed (${res.status}): ${bodyText}`
        );
      }
    })
    .catch((err: unknown) => {
      console.warn(`[Syn-Labs Monitor] POST ${endpoint} request error:`, err);
    });
}
