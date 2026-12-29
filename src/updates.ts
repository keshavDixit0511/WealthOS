import { z } from 'zod';

export const downloads = 'https://raw.githubusercontent.com/keshavDixit0511/WealthOS/android-downloads';
export const releaseSchema = z.object({
  version: z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/),
  versionCode: z.number().int().positive().max(2100000000),
  bytes: z.number().int().positive().max(104857600),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export type Release = z.infer<typeof releaseSchema>;

export async function checkUpdate(installed: number, signal: AbortSignal) {
  const response = await fetch(downloads + '/latest.json', { signal, credentials: 'omit' });
  if (!response.ok) throw Error('Update check failed.');
  const release = releaseSchema.parse(await response.json());
  return release.versionCode > installed ? release : null;
}

// Check silently while the app is active. Ignore stale results after a lock or background transition.
export function watchUpdates(installed: number, notify: (release: Release | null) => void) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let request: AbortController | undefined;
  let last = -Infinity;
  async function check() {
    if (request || Date.now() - last < 60000) return;
    const current = new AbortController();
    request = current;
    const timeout = setTimeout(() => current.abort(), 15000);
    try {
      const release = await checkUpdate(installed, current.signal);
      if (!current.signal.aborted) {
        last = Date.now();
        notify(release);
      }
    } catch {
      // Offline use is normal. The manual check still reports failures.
    } finally {
      clearTimeout(timeout);
      if (request === current) request = undefined;
    }
  }
  return {
    active(on: boolean) {
      clearInterval(timer);
      if (on) {
        void check();
        timer = setInterval(check, 15 * 60000);
      } else {
        request?.abort();
        request = undefined;
      }
    },
  };
}
