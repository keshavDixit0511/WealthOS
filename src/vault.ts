import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { gcm } from '@noble/ciphers/aes';
import { fromByteArray, toByteArray } from 'base64-js';
import { type State, uid, parseBackup } from './domain.ts';
const encode = (s: string) => new TextEncoder().encode(s);
const header = 'WealthOS-AES256GCM-PBKDF2SHA256-600000-v1';
async function key(password: string, salt: Uint8Array) {
  if (password.length < 12) throw Error('Use a passphrase of at least 12 characters.');
  const bytes = encode(password);
  try {
    return await pbkdf2Async(sha256, bytes, salt, { c: 600000, dkLen: 32, asyncTick: 12 });
  } finally {
    bytes.fill(0);
  }
}
export async function seal(text: string, password: string, random: Uint8Array) {
  if (random.length !== 28) throw Error('Random bytes unavailable.');
  const data = encode(text);
  if (data.length > 14_900_000)
    throw Error('Encrypted archive exceeds 20 MB. Export data without attachments or reduce file sizes.');
  const k = await key(password, random.slice(0, 16));
  try {
    return [header, fromByteArray(random), fromByteArray(gcm(k, random.slice(16), encode(header)).encrypt(data))].join(
      '.',
    );
  } finally {
    k.fill(0);
  }
}
export async function unseal(raw: string, password: string) {
  const [tag, salt, body, extra] = raw.split('.');
  if (tag !== header || !body || extra !== undefined || salt.length !== 40 || raw.length > 20_000_000)
    throw Error('Choose a valid WealthOS encrypted backup.');
  const random = toByteArray(salt);
  if (random.length !== 28) throw Error('Invalid backup.');
  const k = await key(password, random.slice(0, 16));
  try {
    return new TextDecoder().decode(gcm(k, random.slice(16), encode(header)).decrypt(toByteArray(body)));
  } catch {
    throw Error('Incorrect passphrase or damaged backup.');
  } finally {
    k.fill(0);
  }
}
export function names(s: State) {
  return new Set(
    [
      ...s.transactions.map((t) => t.attachment),
      ...s.records.flatMap((r) => [r.attachment, r.fields['Local photo']]),
    ].filter((x): x is string => !!x),
  );
}
export function unpack(text: string, current: State) {
  const { data, files } = JSON.parse(text);
  const s = parseBackup(JSON.stringify(data));
  const ids = new Map<string, string>();
  const writes = new Map<string, string>();
  for (const name of names(s)) {
    if (
      !/^[a-z0-9-]+\.(jpg|png|webp|pdf)$/.test(name) ||
      typeof files?.[name] !== 'string' ||
      !files[name] ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(files[name]) ||
      files[name].length % 4
    )
      throw Error('Invalid or missing attachment.');
    const fresh = uid() + '.' + name.split('.')[1];
    ids.set(name, fresh);
    writes.set(fresh, files[name]);
  }
  const incoming: State = {
    ...s,
    reminderPermission: false,
    profile: { ...s.profile, lock: current.profile.lock },
    prefs: s.prefs ? { ...s.prefs, widget: false } : undefined,
    transactions: s.transactions.map((t) => ({ ...t, attachment: ids.get(t.attachment ?? '') })),
    records: s.records.map((r) => ({
      ...r,
      attachment: ids.get(r.attachment ?? ''),
      fields: r.fields['Local photo'] ? { ...r.fields, 'Local photo': ids.get(r.fields['Local photo'])! } : r.fields,
    })),
  };
  return { incoming, writes };
}
