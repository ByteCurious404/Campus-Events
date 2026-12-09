const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

export function parsePageSize(value: string | null): number | null {
  if (value === null) {
    return PAGE_SIZE_OPTIONS[0];
  }
  const size = Number(value);
  return Number.isSafeInteger(size)
    ? PAGE_SIZE_OPTIONS.find((option) => option === size) ?? null
    : null;
}

export function normalizePage(value: string | null): number {
  if (value === null) {
    return 1;
  }
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function pageWindow(
  totalCount: number,
  pageSize: number,
  requestedPage: number,
): {
  currentPage: number;
  totalPages: number;
  offset: number;
  resultStart: number;
  resultEnd: number;
} {
  const totalPages = Math.ceil(totalCount / pageSize);
  const currentPage =
    totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
  const offset = (currentPage - 1) * pageSize;
  return {
    currentPage,
    totalPages,
    offset,
    resultStart: totalCount === 0 ? 0 : offset + 1,
    resultEnd: Math.min(offset + pageSize, totalCount),
  };
}
