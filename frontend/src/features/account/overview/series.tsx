import type { JSX } from "react";
import { Progress } from "@omerdlw/ui-sdk";
import { UNDERLINE_HOVER } from "@/design/tokens";
import { ACCOUNT_OVERVIEW } from "@/features/account/classes";
import type { PublicAccount } from "@guffin/shared/features/account/model";
import { ActivityCalendar } from "@/features/account/activity";
import {
  AccountHeading,
  Favorites,
  moreLabel,
  Reviews,
  Section,
  Year,
} from "./films";
import type { SeriesContinuing, SeriesOverview } from "./queries";
import { ListsShelf } from "@/features/lists/shelf";
import { ShelfCard } from "@/features/library/series";
import {
  formatCompact,
  formatShortDate,
  pluralize,
} from "@guffin/shared/lib/format";
import { accountHref, seriesHref } from "@guffin/shared/lib/site";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { DockLink } from "@/design/dock/link";
import { MediaCard } from "@/design/primitives/media-card";
import { SeriesReviewItems } from "@/features/reviews/series";
import { EmptyLine } from "@/design/primitives/empty-line";

function Stat({ label, value }: { label: string; value: number }): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-zuume text-figure text-ui-foreground tabular-nums">
        {formatCompact(value)}
      </span>
      <span className="text-ui-sm text-ui-foreground-muted">{label}</span>
    </div>
  );
}

function EpisodeBadge({
  episode,
  season,
}: {
  episode: number;
  season: number;
}): JSX.Element {
  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center bg-linear-to-t from-ui-background/90 to-transparent px-3 pt-10 pb-3 text-ui-sm font-medium text-ui-foreground tabular-nums">
      {`S${season}·E${episode}`}
    </span>
  );
}

function ContinueCard({ item }: { item: SeriesContinuing }): JSX.Element {
  const total = Math.max(item.airedTotal, 0);
  const watched = Math.min(item.watchedCount, total);
  const percent = total > 0 ? Math.floor((watched / total) * 100) : 0;
  const href = seriesHref(item.tmdbId);

  return (
    <div className="flex min-w-0 gap-4" data-scene-part="continue">
      <div className="w-16 shrink-0">
        <MediaCard
          fallbackIcon="solar:tv-bold"
          hold={{
            id: item.tmdbId,
            kind: "series",
            posterPath: item.posterPath,
            title: item.title,
          }}
          href={href}
          image={{
            sizes: "64px",
            src: tmdbImageUrl("poster", item.posterPath, "w185"),
          }}
          label={item.title}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
        <DockLink
          className={`truncate text-ui-lg font-medium text-ui-foreground ${UNDERLINE_HOVER}`}
          href={href}
        >
          {item.title}
        </DockLink>
        <div className="flex items-center gap-3">
          <Progress
            aria-label="Watched"
            className="flex-1"
            size="xs"
            value={percent}
          />
          <span className="shrink-0 text-ui-sm text-ui-foreground-muted tabular-nums">
            {watched}/{total}
          </span>
        </div>
        <p className="truncate text-ui-sm text-ui-foreground-muted tabular-nums">
          {[
            item.season && item.episode
              ? `Last S${item.season}·E${item.episode}`
              : null,
            item.lastWatchedAt ? formatShortDate(item.lastWatchedAt) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </div>
  );
}

export function SeriesOverviewView({
  account,
  isOwner,
  overview,
  viewerId,
}: {
  account: PublicAccount;
  isOwner: boolean;
  overview: SeriesOverview;
  viewerId: string | null;
}): JSX.Element {
  const base = accountHref(account.username);
  const link = (path: string) => `${base}/${path}?media=series`;
  const {
    activity,
    continuing,
    favorites,
    lists,
    recent,
    reviews,
    stats,
    popular,
    summary,
    watchlist,
  } = overview;
  const empty =
    stats.started === 0 &&
    recent.length === 0 &&
    favorites.length === 0 &&
    watchlist.length === 0 &&
    lists.length === 0 &&
    summary.rated === 0;

  if (empty) {
    return (
      <EmptyLine>
        {isOwner
          ? "Mark an episode as watched and your series overview fills in"
          : "No series activity yet"}
      </EmptyLine>
    );
  }

  const reviewsIn = (rows: typeof reviews) =>
    rows.length > 0 ? (
      <SeriesReviewItems
        rows={rows}
        signedIn={viewerId !== null}
        username={account.username}
        viewerId={viewerId}
      />
    ) : null;

  return (
    <div className={ACCOUNT_OVERVIEW.page}>
      <Year href={`${link("reviews")}&kind=ratings`} summary={summary}>
        <ActivityCalendar
          days={activity}
          heading={
            <AccountHeading
              aside={
                stats.episodesThisYear > 0
                  ? `${pluralize(stats.episodesThisYear, "episode")} this year`
                  : undefined
              }
              title="The year"
            />
          }
        />
      </Year>

      {favorites.length > 0 || isOwner ? (
        <Favorites
          href={link("likes")}
          isOwner={isOwner}
          items={favorites}
          poster={(item) => (
            <ShelfCard item={item} sizes="(min-width: 1024px) 130px, 20vw" />
          )}
          title="Favorite series"
        />
      ) : null}

      <Section name="stats">
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <Stat label="Series started" value={stats.started} />
          <Stat label="Completed" value={stats.completed} />
          <Stat label="Episodes watched" value={stats.episodes} />
          <Stat label="Planned" value={stats.watchlist} />
        </div>
      </Section>

      {continuing.length > 0 ? (
        <Section name="continue">
          <AccountHeading
            href={`${base}/series`}
            more="All"
            title="Continue watching"
          />
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {continuing.map((item) => (
              <li className="min-w-0" key={item.tmdbId}>
                <ContinueCard item={item} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {recent.length > 0 ? (
        <Section name="recent">
          <AccountHeading
            href={link("diary")}
            more="Diary"
            title="Recently watched"
          />
          <ul className={ACCOUNT_OVERVIEW.recent}>
            {recent.map((item) => (
              <li className="min-w-0" key={item.tmdbId}>
                <ShelfCard
                  item={item}
                  label={`${item.title} · S${item.season}·E${item.episode}`}
                  overlay={
                    <EpisodeBadge episode={item.episode} season={item.season} />
                  }
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {watchlist.length > 0 ? (
        <Section name="watchlist">
          <AccountHeading
            href={link("watchlist")}
            more={moreLabel(stats.watchlist, watchlist.length)}
            title="Watchlist"
          />
          <ul className={ACCOUNT_OVERVIEW.recent}>
            {watchlist.slice(0, 6).map((item) => (
              <li className="min-w-0" key={item.tmdbId}>
                <ShelfCard item={item} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Reviews
        href={(order) =>
          `${link("reviews")}&kind=written${order === "popular" ? "&sort=likes_desc" : ""}`
        }
        more={moreLabel(summary.written, reviews.length)}
        popular={reviewsIn(popular)}
        recent={reviewsIn(reviews)}
      />

      {lists.length > 0 ? (
        <Section name="lists">
          <AccountHeading href={link("lists")} more="All" title="Lists" />
          <ListsShelf
            empty={null}
            isOwner={false}
            kind="series"
            page={{ items: lists, next: null, total: lists.length }}
            query=""

            username={account.username}
          />
        </Section>
      ) : null}
    </div>
  );
}
