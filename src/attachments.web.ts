export async function chooseAttachment(_photoOnly: boolean): Promise<string | null> {
  throw new Error('Private attachments are available in the mobile app.');
}
export function attachmentUri(_name: string): string | undefined { return undefined; }
export function deleteAttachment(_name: string) {}
export function clearAttachments() {}
