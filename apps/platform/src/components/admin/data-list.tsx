import { cn } from "@/lib/utils";

// The team panel's one way to show rows of facts (E52): a table from 768px, and on a phone one
// card per row with the same columns as label and value, so nothing scrolls sideways. The first
// column names the row (the card's title); "actions" goes under each card and in the last cell.

export interface DataColumn<T> {
  key: string;
  label: string;
  cell: (row: T) => React.ReactNode;
}

export function DataList<T>({
  caption,
  rows,
  rowKey,
  columns,
  actions,
  rowClassName,
}: {
  caption: string;
  rows: T[];
  rowKey: (row: T) => string;
  columns: DataColumn<T>[];
  actions?: (row: T) => React.ReactNode;
  rowClassName?: (row: T) => string | undefined;
}) {
  const [first, ...rest] = columns;
  if (!first) return null;
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-line bg-card md:block">
        <table className="w-full border-collapse text-left text-[0.9375rem]">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-table text-[0.8125rem] text-ink-soft">
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" className="px-4 py-3 font-semibold">
                  {column.label}
                </th>
              ))}
              {actions && (
                <th scope="col" className="px-4 py-3 font-semibold">
                  Ações
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className={cn("border-t border-line align-top", rowClassName?.(row))}
              >
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  {first.cell(row)}
                </th>
                {rest.map((column) => (
                  <td key={column.key} className="px-4 py-3">
                    {column.cell(row)}
                  </td>
                ))}
                {actions && (
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      {actions(row)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label={caption} className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className={cn(
              "grid gap-3 rounded-xl border border-line bg-card p-4",
              rowClassName?.(row),
            )}
          >
            <div>{first.cell(row)}</div>
            <dl className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-4 gap-y-1 text-[0.9375rem]">
              {rest.map((column) => (
                <div key={column.key} className="contents">
                  <dt className="text-ink-soft">{column.label}</dt>
                  <dd className="break-words">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {actions && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{actions(row)}</div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
