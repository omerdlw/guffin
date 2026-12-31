import { type JSX, type ReactNode, useState } from "react";
import { Segmented } from "@omerdlw/ui-sdk";
import {
  ACCOUNT_OVERVIEW,
  ACCOUNT_RATINGS,
  ACCOUNT_SECTION,
} from "@/features/account/classes";
import { AccountRatings } from "@/features/account/ratings";
import type { ReviewSummary } from "@guffin/shared/features/reviews/model";
import {
  FAVORITES_MAX,
  type PublicAccount,
} from "@guffin/shared/features/account/model";
import { PosterMarks } from "@/features/reviews/marks";
import { tmdbPosterImage } from "@guffin/shared/lib/tmdb";
import { formatWhole, pluralize } from "@guffin/shared/lib/format";
import { accountHref, movieHref, reviewHref } from "@guffin/shared/lib/site";
import { ActivityCalendar } from "@/features/account/activity";
import { ListsShelf } from "@/features/lists/shelf";
import { AccountPart } from "@/features/account/theme";
import { ReviewsList } from "@/features/reviews/feed";
import { DockLink } from "@/design/dock/link";
import { Icon } from "@/design/primitives/icon";
import { MediaCard, MoviePosterLink } from "@/design/primitives/media-card";
import type {
  OverviewTitle,
  AccountNumbers,
  AccountOverview,
  RecentTitle,
} from "./queries";

const POSTER_SIZES = "(min-width: 1024px) 80px, 16vw";

export function Section({
  children,
  name,
}: {
  children: ReactNode;
  name: string;
}): JSX.Element {
  return (
    <section className="flex w-full min-w-0 flex-col" data-section={name}>
      {children}
    </section>
  );
}

function asMovie(item: OverviewTitle) {
  return {
    id: item.tmdbId,
    posterPath: item.posterPath,
    title: item.title,
    year: item.year ? Number(item.year) : null,
  };
}

export function Favorites<T extends { tmdbId: number }>({
  href,
  isOwner,
  items,
  poster,
  title,
}: {
  href: string;
  isOwner: boolean;
  items: T[];
  poster: (item: T) => ReactNode;
  title: string;
}): JSX.Element | null {
  if (items.length === 0 && !isOwner) return null;
  const open = isOwner ? FAVORITES_MAX - items.length : 0;

  return (
    <Section name="favorites">
      <AccountHeading
        href={href}
        more={isOwner ? "Edit" : "Likes"}
        title={title}
      />
      <ol className={ACCOUNT_OVERVIEW.favorites}>
        {items.map((item, index) => (
          <AccountPart
            as="li"
            className="min-w-0"
            index={index}
            key={item.tmdbId}
            name="favorite"
          >
            {poster(item)}
          </AccountPart>
        ))}
        {Array.from({ length: open }, (_, slot) => (
          <AccountPart
            as="li"
            className="min-w-0"
            index={items.length + slot}
            key={`open-${slot}`}
            name="favorite"
          >
            <DockLink
              aria-label="Pin a favorite from your likes"
              className="center aspect-2/3 rounded-ui-md border border-dashed border-ui-border text-ui-foreground-muted/60 hover:text-ui-foreground-muted"
              href={href}
            >
              <Icon icon="solar:add-bold" size={20} />
            </DockLink>
          </AccountPart>
        ))}
      </ol>
    </Section>
  );
}

function RecentTile({
  item,
  username,
}: {
  item: RecentTitle;
  username: string;
}): JSX.Element {
  const label = item.year ? `${item.title} (${item.year})` : item.title;

  return (
    <li className="min-w-0" data-scene-part="tile">
      <MediaCard
        fallbackIcon="solar:clapperboard-play-bold"
        fallbackIconSize={20}
        hold={{
          id: item.tmdbId,
          kind: "movie",
          posterPath: item.posterPath,
          title: item.title,
        }}
        href={
          item.hasReview
            ? reviewHref("movie", item.tmdbId, username)
            : movieHref(item.tmdbId)
        }
        image={{
          sizes: "(min-width: 1024px) 160px, 30vw",
          ...tmdbPosterImage(item.posterPath),
        }}
        label={label}
        overlay={
          <PosterMarks
            hasReview={item.hasReview}
            isRewatch={item.isRewatch}
            liked={item.liked}
            rating={item.rating}
            tint={item.tint}
          />
        }
        tooltip={label}
      />
    </li>
  );
}

function Recent({
  href,
  items,
  username,
}: {
  href: string;
  items: RecentTitle[];
  username: string;
}): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <Section name="recent">
      <AccountHeading href={href} more="All" title="Recently watched" />
      <ul className={ACCOUNT_OVERVIEW.recent}>
        {items.map((item) => (
          <RecentTile item={item} key={item.tmdbId} username={username} />
        ))}
      </ul>
    </Section>
  );
}

function Watchlist({
  className,
  href,
  items,
  total,
}: {
  className: string;
  href: string;
  items: OverviewTitle[];
  total: number;
}): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <Section name="watchlist">
      <AccountHeading
        href={href}
        more={moreLabel(total, items.length, formatWhole)}
        title="Watchlist"
      />
      <ul className={className}>
        {items.map((item) => (
          <li className="min-w-0" key={item.tmdbId}>
            <MoviePosterLink movie={asMovie(item)} sizes={POSTER_SIZES} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export const moreLabel = (
  total: number,
  shown: number,
  format: (value: number) => string = String,
): string => (total > shown ? `All ${format(total)}` : "All");

export function AccountOverviewView({
  account,
  isOwner,
  numbers,
  overview,
  signedIn,
}: {
  account: PublicAccount;
  isOwner: boolean;
  numbers: AccountNumbers;
  overview: AccountOverview;
  signedIn: boolean;
}): JSX.Element {
  const base = accountHref(account.username);
  const link = (path: string) => `${base}/${path}`;
  const { favorites, lists, popular, recent, reviews, summary, watchlist } =
    overview;

  const { thisYear } = numbers.stats;
  const pinned = favorites.length > 0 || isOwner;

  const reviewsIn = (items: typeof reviews) =>
    items.length > 0 ? (
      <ReviewsList
        isOwner={isOwner}
        kind="written"
        page={{ items, next: null, total: items.length }}
        signedIn={signedIn}
        username={account.username}
      />
    ) : null;

  return (
    <div className={ACCOUNT_OVERVIEW.page}>
      <Year href={link("reviews?kind=ratings")} summary={summary}>
        <ActivityCalendar
          days={numbers.activity}
          heading={
            <AccountHeading
              aside={
                thisYear > 0
                  ? `${pluralize(thisYear, "film")} this year`
                  : undefined
              }
              title="The year"
            />
          }
        />
      </Year>

      {pinned ? (
        <Favorites
          href={link("likes")}
          isOwner={isOwner}
          items={favorites}
          poster={(item) => (
            <MoviePosterLink
              movie={asMovie(item)}
              sizes="(min-width: 1024px) 130px, 20vw"
            />
          )}
          title="Favorite films"
        />
      ) : null}

      <Recent
        href={link("activity")}
        items={recent}
        username={account.username}
      />

      <Watchlist
        className={ACCOUNT_OVERVIEW.recent}
        href={link("watchlist")}
        items={watchlist.slice(0, 6)}
        total={numbers.stats.watchlist}
      />

      <Reviews
        href={(order) =>
          link(
            order === "recent"
              ? "reviews?kind=written"
              : "reviews?kind=written&sort=likes_desc",
          )
        }
        more={moreLabel(summary.written, reviews.length, formatWhole)}
        popular={reviewsIn(popular)}
        recent={reviewsIn(reviews)}
      />

      {lists.length > 0 ? (
        <Section name="lists">
          <AccountHeading
            href={link("lists")}
            more={moreLabel(numbers.stats.lists, lists.length, formatWhole)}
            title="Lists"
          />
          <ListsShelf
            empty={null}
            isOwner={false}
            kind="movie"
            page={{ items: lists, next: null, total: lists.length }}
            query=""

            username={account.username}
          />
        </Section>
      ) : null}
    </div>
  );
}

export function AccountHeading({
  aside,
  href,
  more,
  title,
}: {
  aside?: ReactNode;
  href?: string;
  more?: string;
  title: string;
}): JSX.Element {
  const all =
    href && more ? (
      <DockLink className={ACCOUNT_SECTION.more} href={href}>
        {more}
        <Icon icon="solar:alt-arrow-right-linear" size={12} />
      </DockLink>
    ) : null;
  return (
    <AccountPart className={ACCOUNT_SECTION.header} name="header">
      <h2 className={ACCOUNT_SECTION.title}>{title}</h2>
      {aside || all ? (
        <div className="flex items-center gap-4">
          {aside ? (
            <span className={ACCOUNT_SECTION.aside}>{aside}</span>
          ) : null}
          {all}
        </div>
      ) : null}
    </AccountPart>
  );
}

export function Year({
  children,
  href,
  summary,
}: {
  children: ReactNode;
  href: string;
  summary: ReviewSummary;
}): JSX.Element {
  if (summary.rated === 0) return <>{children}</>;
  return (
    <div className={ACCOUNT_OVERVIEW.year}>
      {children}
      <section className="flex flex-col lg:hidden" data-section="ratings">
        <AccountHeading title="Ratings" />
        <AccountRatings
          className={ACCOUNT_RATINGS.beside}
          href={href}
          summary={summary}
        />
      </section>
    </div>
  );
}

type ReviewOrder = "popular" | "recent";

export function Reviews({
  href,
  popular,
  recent,
  more,
}: {
  href: (order: ReviewOrder) => string;
  more: string;
  popular: ReactNode;
  recent: ReactNode;
}): JSX.Element | null {
  const [chosen, choose] = useState<ReviewOrder>("recent");
  if (!recent && !popular) return null;
  const order = !recent ? "popular" : !popular ? "recent" : chosen;
  return (
    <Section name="reviews">
      <AccountHeading
        aside={
          recent && popular ? (
            <Segmented
              aria-label="Which reviews"
              className="h-ui-sm"
              items={[
                { label: "Recent", value: "recent" },
                { label: "Popular", value: "popular" },
              ]}
              onChange={choose}
              value={order}
            />
          ) : undefined
        }
        href={href(order)}
        more={order === "recent" ? more : "All"}
        title="Reviews"
      />
      <div data-swap={chosen === "recent" ? undefined : ""} key={order}>
        {order === "recent" ? recent : popular}
      </div>
    </Section>
  );
}
