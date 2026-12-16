const key = 'wealth-os.workspace.v1';

export async function readData() {
  return globalThis.localStorage.getItem(key);
}
export async function writeData(document: string) {
  globalThis.localStorage.setItem(key, document);
}
