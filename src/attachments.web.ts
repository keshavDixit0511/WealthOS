export async function chooseAttachment(_photoOnly: boolean): Promise<string | null> {
  throw new Error('Private attachments are available in the mobile app.');
}
export function attachmentUri(_name: string): string | undefined { return undefined; }
export function deleteAttachment(_name: string) {}
export function clearAttachments() {}
export async function readPrivate(_name:string,_limit:number):Promise<string>{throw Error('Open this archive on mobile.')}
export function writePrivate(_name:string,_data:string){throw Error('Restore archives with attachments in the mobile app.')}
