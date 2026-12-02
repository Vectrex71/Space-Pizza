const DEFAULT_MONITOR_URL =
  'https://ais-pre-f2nkxh4jwzzwsvw3iinwko-159566478505.europe-west3.run.app/api/hit';
const DEFAULT_SERVICE_ID = 'space-pizza';
const SESSION_KEY = 'synlabs_monitor_wake_v1';

function resolveEndpoint(): string {
  const envUrl = import.meta.env.VITE_MONITOR_URL as string | undefined;
  const raw = (envUrl && envUrl.trim().length > 0 ? envUrl.trim() : DEFAULT_MONITOR_URL).replace(
    /\/+$/,
    ''
  );
  // Allow configuring either the base host (https://host) or full endpoint (https://host/api/hit)
  if (/\/api\/(hit|report)$/i.test(raw)) {
    return raw;
  }
  return `${raw}/api/hit`;
}

function resolveServiceId(): string {
  const envId = import.meta.env.VITE_MONITOR_SERVICE_ID as string | undefined;
  return envId && envId.trim().length > 0 ? envId.trim() : DEFAULT_SERVICE_ID;
}

/**
 * Passive, non-blocking wake beacon for the Syn-Labs TV Dashboard.
 * Throttled strictly once per browser session via sessionStorage.
 */
export function sendSynLabsWakeBeacon(): void {
  if (typeof window === 'undefined') return;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
      return;
    }
    window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Proceed even if sessionStorage is restricted in sandboxed iframes
  }

  const endpoint = resolveEndpoint();
  const payload = JSON.stringify({
    id: resolveServiceId(),
    event: 'wake',
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'text/plain' });
      const queued = navigator.sendBeacon(endpoint, blob);
      if (queued) return;
    }
  } catch {
    // Fall through to keepalive fetch fallback
  }

  try {
    void fetch(endpoint, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain' },
      body: payload,
    }).catch(() => {});
  } catch {
    // Silent failure: telemetry must never impact gameplay
  }
}
