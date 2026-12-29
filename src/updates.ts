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
