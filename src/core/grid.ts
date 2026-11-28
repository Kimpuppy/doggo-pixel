/** A grid's rows without indent; leading and trailing empty lines are dropped, empty lines between rows are kept as rows. */
export function gridRows(text: string): string[] {
  const rows = text.split(/\r?\n/).map((r) => r.trimStart());
  let first = 0;
  let end = rows.length;
  while (first < end && rows[first] === "") first++;
  while (end > first && rows[end - 1] === "") end--;
  return rows.slice(first, end);
}
