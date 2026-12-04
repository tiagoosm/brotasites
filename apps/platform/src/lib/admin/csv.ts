// Spreadsheets the team downloads (E52 PR 6). Excel in pt-BR opens ";" separated UTF-8 with a
// BOM. A text cell that starts like a formula (= + - @, tab, carriage return) gets a leading
// apostrophe: a site name a client typed opens as text, never runs as a formula.

export type CsvCell = string | number | null | undefined;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[;"\r\n]/.test(text)) text = `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header, ...rows].map((row) => row.map(cell).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}
