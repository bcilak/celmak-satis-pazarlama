export type SavedView = { name: string; query: string };
export function readSavedViews(raw: string | null): SavedView[] {
  try {
    const data: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (item): item is SavedView =>
          !!item &&
          typeof item === "object" &&
          typeof item.name === "string" &&
          item.name.trim().length > 0 &&
          item.name.length <= 48 &&
          typeof item.query === "string" &&
          item.query.length <= 4096,
      )
      .slice(0, 8);
  } catch {
    return [];
  }
}
export function filterQuery(params: URLSearchParams): string {
  const query = new URLSearchParams(params);
  query.delete("sayfa");
  query.delete("page");
  query.sort();
  return query.toString();
}
