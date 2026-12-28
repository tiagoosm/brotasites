import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Every column the platform reads with `.from("table").select("…")` exists in the migrations.
// The tests answer from fakes, so a column that does not exist passed them all and only failed in
// production: "sites.plan" hid the whole list of sites from the team from 2026-12-03 to 12-28.

const MIGRATIONS = join(__dirname, "../../../../../supabase/migrations");
const SOURCE = join(__dirname, "../..");

/** Splits on commas outside parentheses: "a, b(c, d)" is ["a", "b(c, d)"]. */
function parts(list: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of list) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      found.push(current.trim());
      current = "";
    } else current += char;
  }
  return [...found, current.trim()].filter(Boolean);
}

function tableColumns(): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  const sql = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(join(MIGRATIONS, name), "utf8").replace(/--.*$/gm, ""))
    .join("\n");
  for (const match of sql.matchAll(
    /create table (?:if not exists )?public\.(\w+) \(([\s\S]*?)\n\);/g,
  )) {
    const names = parts(match[2] ?? "").map((line) => line.split(/\s+/)[0] ?? "");
    tables.set(match[1] as string, new Set(names));
  }
  for (const match of sql.matchAll(/alter table (?:only )?public\.(\w+)([\s\S]*?);/g)) {
    for (const added of (match[2] ?? "").matchAll(/add column (?:if not exists )?(\w+)/g))
      tables.get(match[1] as string)?.add(added[1] as string);
    for (const dropped of (match[2] ?? "").matchAll(/drop column (?:if exists )?(\w+)/g))
      tables.get(match[1] as string)?.delete(dropped[1] as string);
  }
  return tables;
}

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
  });
}

/** The columns of one select that the table does not have, embedded tables included. */
function missing(tables: Map<string, Set<string>>, table: string, select: string): string[] {
  const columns = tables.get(table);
  if (!columns) return [`${table} (no such table)`];
  return parts(select).flatMap((part) => {
    const embedded = /^(?:\w+:)?(\w+)(?:!\w+)*\(([\s\S]*)\)$/.exec(part);
    if (embedded) return missing(tables, embedded[1] as string, embedded[2] as string);
    const column = part.replace(/^\w+:(?!:)/, "").split(/->|::/)[0] as string;
    return column === "*" || columns.has(column) ? [] : [`${table}.${column}`];
  });
}

describe("the columns the platform reads", () => {
  const tables = tableColumns();

  it("reads the tables from the migrations", () => {
    expect(tables.get("payments")?.has("plan")).toBe(true);
    expect(tables.get("sites")?.has("status_changed_at")).toBe(true);
    expect(missing(tables, "sites", "id, nope, payments(plan, other)")).toEqual([
      "sites.nope",
      "payments.other",
    ]);
  });

  it("all exist in the database", () => {
    let reads = 0;
    const wrong = sourceFiles(SOURCE).flatMap((path) => {
      const code = readFileSync(path, "utf8");
      return [
        ...code.matchAll(
          /\.from\("(\w+)"\)(?:(?!\.from\()[^;]){0,160}?\.select\(\s*(?:"([^"]+)"|`([^`$]+)`)/g,
        ),
      ].flatMap((match) => {
        reads += 1;
        return missing(tables, match[1] as string, (match[2] ?? match[3]) as string).map(
          (column) => `${path.slice(SOURCE.length + 1)}: ${column}`,
        );
      });
    });
    expect(reads).toBeGreaterThan(50);
    expect(wrong).toEqual([]);
  });
});
