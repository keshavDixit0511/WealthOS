export async function exportFile(name: string, content: string, mimeType: string) {
  const uri = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = uri;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1000);
}
export async function importFile(limit = 20_000_000): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.addEventListener('change', async () => {
      try {
        const file = input.files?.[0];
        if (file && file.size > limit) throw new Error('The selected file exceeds ' + limit / 1e6 + ' MB.');
        resolve(file ? await file.text() : null);
      } catch (error) { reject(error); }
    }, { once: true });
    input.click();
  });
}
