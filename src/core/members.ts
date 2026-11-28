// A sheet's member as written: an asset's name, or a glob with * for any run of characters.

/**
 * The assets a sheet member names, in the order of `names`; a glob skips parts (_names) unless it starts with _.
 * Shared by the load check and sheet packing so both agree.
 */
export function memberMatches(member: string, names: string[]): string[] {
  const re = new RegExp("^" + member.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  return names.filter((n) => re.test(n) && (member.includes("*") ? !n.startsWith("_") || member.startsWith("_") : true));
}
