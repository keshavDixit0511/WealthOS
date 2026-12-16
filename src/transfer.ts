export function parseCsv(raw: string) {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else if (quoted || !cell) quoted = !quoted;
      else throw new Error('Invalid quoted CSV field.');
    } else if (!quoted && char === ',') {
      row.push(cell);
      cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      row.push(cell);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      cell = '';
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else cell += char;
  }
  if (quoted) throw new Error('A quoted CSV field is missing its closing quote.');
  if (row.length || cell) rows.push([...row, cell]);
  if (!rows.length) return [];
  const [headers, ...entries] = rows;
  const keys = headers.map(value => value.trim().toLowerCase());
  if (keys.some(key => !key) || new Set(keys).size !== keys.length) throw new Error('CSV headers must be unique.');
  return entries.map((entry, i) => {
    if (entry.length !== keys.length) throw new Error('Unexpected number of columns on data row ' + (i + 1) + '.');
    return Object.fromEntries(keys.map((key, j) => [key, entry[j].trim()]));
  });
}
export function csv(rows: (string | number | null)[][]) {
  return rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]!);
