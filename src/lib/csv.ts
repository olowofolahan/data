// Spreadsheet-safe CSV: cells that start with = + - @ (even after spaces or control characters),
// or with tab or CR, get a leading apostrophe so Excel or Sheets will not run them; every cell is quoted.
export function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v);
  if (/^[\s\x00-\x1f]*[=+\-@]|^[\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
