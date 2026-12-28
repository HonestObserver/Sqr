/**
 * Minimal CSV builder (pure TypeScript) for DPDP exports and org exports.
 * Escapes quotes/newlines and neutralizes spreadsheet formula prefixes.
 */
export type CsvCell = string | number | bigint | boolean | null | undefined;

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'bigint' ? value.toString() : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}
