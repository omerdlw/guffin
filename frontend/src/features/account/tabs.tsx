import { type JSX, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "@/lib/router";
import { DockLink } from "@/design/dock/link";
import { accountHref } from "@guffin/shared/lib/site";
import { MEDIA_PAGES } from "@guffin/shared/features/library/model";
import { LayoutGroup, m } from "@/motion";
import { cursorProps } from "@/motion/cursor/props";
import { formatCount } from "@guffin/shared/features/account/model";
import { ACCOUNT_TABS } from "./classes";
import type { AccountCounts } from "./queries";

const SECTIONS = [
  { key: "", label: "Overview" },
  { key: "activity", label: "Activity" },
  { key: "posts", label: "Posts" },
  { key: "movies", label: "Movies" },
  { key: "series", label: "Series" },
  { key: "diary", label: "Diary" },
  { key: "reviews", label: "Reviews" },
  { key: "watchlist", label: "Watchlist" },
  { key: "lists", label: "Lists" },
  { key: "likes", label: "Likes" },
] as const;

export function AccountTabs({
  counts,
  username,
}: {
  counts: AccountCounts | null;
  username: string;
}): JSX.Element {
  const totals: Partial<Record<string, number>> = counts
    ? { lists: counts.lists, movies: counts.watched, series: counts.series }
    : {};
  const pathname = usePathname();
  const base = accountHref(username);
  const current = decodeURIComponent(pathname)
    .slice(decodeURIComponent(base).length + 1)
    .split("/")[0];
  const series =
    useSearchParams().get("media") === "series" || current === "series";
  const strip = useRef<HTMLElement>(null);

  useEffect(() => {
    const frame = strip.current;
    const chosen = frame?.querySelector("[aria-current=page]");
    if (!frame || !chosen) return;
    const outer = frame.getBoundingClientRect();
    const inner = chosen.getBoundingClientRect();
    if (inner.left >= outer.left && inner.right <= outer.right) return;
    frame.scrollLeft +=
      inner.left - outer.left - (outer.width - inner.width) / 2;
  }, [current]);

  return (
    <m.nav
      aria-label="Profile sections"
      className={ACCOUNT_TABS.frame}
      data-scene-part="tabs"
      ref={strip}
    >
      <LayoutGroup>
        <ul className={ACCOUNT_TABS.list}>
          {SECTIONS.map(({ key, label }) => {
            const path = key ? `${base}/${key}` : base;
            const href =
              series && MEDIA_PAGES.has(key) ? `${path}?media=series` : path;
            return (
              <li key={key}>
                <DockLink
                  aria-current={key === current ? "page" : undefined}
                  className={ACCOUNT_TABS.item}
                  href={href}
                  {...cursorProps({ fit: "snug" })}
                >
                  {label}
                  {totals[key] ? (
                    <span className={ACCOUNT_TABS.count}>
                      {formatCount(totals[key])}
                    </span>
                  ) : null}
                  {key === current ? (
                    <m.span
                      aria-hidden="true"
                      className={ACCOUNT_TABS.mark}
                      layout="account-tab"
                      timing={{ duration: 0.4, bounce: 0 }}
                    />
                  ) : null}
                </DockLink>
              </li>
            );
          })}
        </ul>
      </LayoutGroup>
    </m.nav>
  );
}
