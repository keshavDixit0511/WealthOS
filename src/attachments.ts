import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from './domain';

const folderName = 'wealth-os-attachments';
const names = /^[a-z0-9-]+\.(jpg|png|webp|pdf)$/;
const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' } as Record<string, string>;
const directory = () => new Directory(Paths.document, folderName);
export async function chooseAttachment(photoOnly: boolean) {
  const types = Object.keys(extension).filter(type => !photoOnly || type.startsWith('image/'));
  const result = await getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  const source = new File(asset.uri);
  try {
    const type = asset.mimeType ?? '';
    if (!types.includes(type)) throw new Error('Choose a supported JPEG, PNG, WebP or PDF.');
    if (source.size > 12_000_000) throw new Error('Choose a file under 12 MB.');
    const target = directory();
    target.create({ idempotent: true, intermediates: true });
    const name = uid() + '.' + extension[type];
    source.copy(new File(target, name));
    return name;
  } finally {
    if (source.uri.startsWith(Paths.cache.uri) && source.exists) source.delete();
  }
}
export function attachmentUri(name: string) {
  if (!names.test(name)) return undefined;
  const file = new File(directory(), name);
  return file.exists ? file.uri : undefined;
}
export function deleteAttachment(name: string) {
  if (!names.test(name)) return;
  const file = new File(directory(), name);
  if (file.exists) file.delete();
}
export function clearAttachments() {
  const folder = directory();
  if (folder.exists) folder.delete();
}
