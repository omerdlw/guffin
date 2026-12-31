import { type JSX, useEffect, useRef, useTransition } from "react";
import { Pagination } from "@omerdlw/ui-sdk";
import { PAGE_PARAM, readPageNumber } from "@guffin/shared/lib/params";
import {
  usePathname,
  useAhead,
  useRouter,
  useSearchParams,
} from "@/lib/router";
import { scrollPage } from "@/motion/core/scroll";

const HEAD_ROOM = 96;

export function Pager({
  size,
  total,
}: {
  size: number;
  total: number;
}): JSX.Element | null {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const current = readPageNumber(Object.fromEntries(search));
  const [aimed, aim] = useAhead(current);
  const count = Math.ceil(total / size);

  const hrefOf = (page: number) => {
    const params = new URLSearchParams(search);
    if (page > 1) params.set(PAGE_PARAM, String(page));
    else params.delete(PAGE_PARAM);
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };

  const lost = current > 1 && total === 0;
  const first = hrefOf(1);
  useEffect(() => {
    if (lost) router.replace(first);
  }, [first, lost, router]);

  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(current);
  useEffect(() => {
    if (seen.current === current) return;
    seen.current = current;
    const list = root.current?.parentElement;
    if (!list) return;
    const top = list.getBoundingClientRect().top + window.scrollY - HEAD_ROOM;
    if (top < window.scrollY) scrollPage(Math.max(0, top));
  }, [current]);

  if (count < 2) return null;

  return (
    <div className="flex justify-center" ref={root}>
      <Pagination
        count={count}
        onChange={(page) => {
          aim(page);
          startTransition(() => router.push(hrefOf(page)));
        }}
        page={Math.min(aimed, count)}
        size="sm"
      />
    </div>
  );
}
