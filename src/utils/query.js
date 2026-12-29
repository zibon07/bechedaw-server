// Query-string values can arrive as arrays or objects (?a[$ne]=1), so anything
// that is not a plain string is ignored before it reaches MongoDB.
export function queryString(value, maxLength = 100) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export function queryNumber(value) {
  const text = queryString(value, 20);
  if (!text) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getPagination(query, { defaultLimit = 10, maxLimit = 50 } = {}) {
  const page = Math.min(Math.max(Math.trunc(queryNumber(query.page) ?? 1), 1), 10000);
  const limit = Math.min(
    Math.max(Math.trunc(queryNumber(query.limit) ?? defaultLimit), 1),
    maxLimit
  );
  return { page, limit, skip: (page - 1) * limit };
}

export function paginationMeta({ page, limit }, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  };
}
