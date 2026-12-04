import Link from "next/link";

export function pageNumber(value: unknown, total: number, size = 15) {
  const pages = Math.max(1, Math.ceil(total / size));
  const requested = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  return { page: Math.min(pages, Math.max(1, requested)), pages, size };
}

export default function AdminPagination({ total, page, pages, pathname, filters = {} }: {
  total: number; page: number; pages: number; pathname: string; filters?: Record<string, string>;
}) {
  const url = (target: number) => {
    const params = new URLSearchParams(filters);
    params.set("page", String(target));
    return `${pathname}?${params}`;
  };
  return <div className="console-pagination">
    <span>共 {total} 条记录 · 第 {page} / {pages} 页</span>
    <nav aria-label="分页">
      {page > 1 ? <Link href={url(page - 1)}>上一页</Link> : <span aria-disabled="true">上一页</span>}
      {page < pages ? <Link href={url(page + 1)}>下一页</Link> : <span aria-disabled="true">下一页</span>}
    </nav>
  </div>;
}
