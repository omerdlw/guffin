import {
  type ComponentType,
  type JSX,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useGlobalEvent } from "@omerdlw/core/hooks";
import { report } from "@omerdlw/core/utils";
import {
  DetailBloom,
  DetailPart,
  DetailSection,
  DetailSwap,
} from "@/features/detail/theme";
import { RatingStars, Star } from "@/features/reviews/rating";
import { REVIEW_ROW, ReviewCard, ReviewMeta } from "@/features/reviews/card";
import { setReviewsPager, setReviewsSwitch } from "@/features/reviews/controls";
import { sharedEngine } from "@/motion/core/engine";
import { scrollPage } from "@/motion/core/scroll";
import {
  isMovieReviewFilter,
  isMovieReviewSort,
  isRated,
  MOVIE_REVIEW_FILTERS,
  MOVIE_REVIEW_SORTS,
  type MovieReview,
  type MovieReviewFilter,
  type MovieReviewSort,
  REVIEW_BOARD_FIRST,
  REVIEW_BOARD_MORE,
  REVIEW_EVENTS,
  type ReviewStats,
} from "@guffin/shared/features/reviews/model";
import { useLoad } from "@omerdlw/core/hooks";
import type { ActionResult } from "@guffin/shared/lib/result";
import { accountHref } from "@guffin/shared/lib/site";
import { accountTip } from "@/design/primitives/tip";
import { DockLink, useDockLinkClick } from "@/design/dock/link";
import { Chapter } from "@/design/primitives/chapter";
import { Icon } from "@/design/primitives/icon";
import { Avatar, Button, Select } from "@omerdlw/ui-sdk";
import { marqueeClass } from "@/design/tokens";
import { TITLE_LIMITS } from "@/features/detail/page.model";
import { CARDS_MOST, lettersShown } from "./chorus/model";
import { ReviewChorus } from "./chorus/view";

export interface ReviewActionsProps {
  id: number;
  review: MovieReview;
  title: string;
  viewerId: string | null;
}

export interface ReviewBoard {
  Actions: ComponentType<ReviewActionsProps>;
  href: (id: number, options: { sort?: string }) => string;
  noun: string;
  read: (
    id: number,
    options: {
      filter: MovieReviewFilter;
      from: number;
      limit: number;
      sort: MovieReviewSort;
    },
  ) => Promise<
    ActionResult<{
      reviews: MovieReview[];
      stats: ReviewStats;
      total: number;
      viewerId: string | null;
    }>
  >;
  readOwn: (
    id: number,
  ) => Promise<ActionResult<{ review: MovieReview | null }>>;
}

interface Titled {
  board: ReviewBoard;
  id: number;
  title: string;
}

interface Digest {
  mine: MovieReview | null;
  popular: MovieReview[];
  recent: MovieReview[];
  total: number;
  viewerId: string | null;
}

interface ReviewsQuery {
  filter: MovieReviewFilter;
  sort: MovieReviewSort;
}

interface ReviewsPage {
  key: string;
  reviews: MovieReview[];
  stats: ReviewStats;
  total: number;
  viewerId: string | null;
}

const SORT_LABELS: Record<MovieReviewSort, string> = {
  likes_asc: "Least liked",
  likes_desc: "Most liked",
  newest: "Newest",
  oldest: "Oldest",
  rating_asc: "Lowest rated",
  rating_desc: "Highest rated",
};

const REVIEW_SORT_OPTIONS = MOVIE_REVIEW_SORTS.map((sort) => ({
  label: SORT_LABELS[sort.value],
  value: sort.value,
}));

function emptyReviewsMessage(filter: string): string {
  return filter !== "all"
    ? "No reviews match this filter"
    : "No reviews yet. Be the first.";
}

async function loadDigest(board: ReviewBoard, id: number) {
  const read = (sort: MovieReviewSort) =>
    board.read(id, { filter: "all", from: 0, limit: CARDS_MOST, sort });
  const [popular, recent, mine] = await Promise.all([
    read("likes_desc"),
    read("newest"),
    board.readOwn(id),
  ]);
  if (!popular.success) return popular;
  if (!recent.success) return recent;
  if (!mine.success) report("Review digest", mine.error);
  const own = mine.success ? mine.review : null;
  const others = (review: MovieReview) => review.id !== own?.id;
  return {
    mine: own,
    popular: popular.reviews.some((review) => review.likesCount > 0)
      ? popular.reviews.filter(others)
      : [],
    recent: recent.reviews.filter(others),
    total: recent.total,
    viewerId: recent.viewerId,
  } satisfies Digest;
}

function useReviewRefresh(): number {
  const [version, setVersion] = useState(0);
  useGlobalEvent<{ reason?: string }>(REVIEW_EVENTS.CHANGE, (payload) => {
    if (payload?.reason !== "like") setVersion((current) => current + 1);
  });
  return version;
}

function LitTitleLike({ author, noun }: { author: string; noun: string }) {
  return (
    <DetailPart as="span" className="inline-flex shrink-0" name="star">
      <Icon
        aria-label={`${author} liked this ${noun}`}
        className="text-liked"
        icon="solar:heart-bold"
        size={12}
      />
    </DetailPart>
  );
}

function LitStars({ rating }: { rating: number | null }): JSX.Element {
  if (!isRated(rating)) return <RatingStars rating={rating} />;
  const value = Math.min(5, rating);
  return (
    <DetailPart as="span" className="inline-flex items-center" name="star">
      <span
        aria-label={`${value} out of 5`}
        className="inline-flex items-center gap-1"
        role="img"
        title={`${value} out of 5`}
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Star fill={value - index} key={index} size={14} />
        ))}
      </span>
    </DetailPart>
  );
}

function ReviewEntry({
  board,
  dense,
  fold,
  id,
  own = false,
  review,
  title,
  viewerId,
}: Titled & {
  dense?: boolean;
  fold?: "short" | "tall";
  own?: boolean;
  review: MovieReview;
  viewerId: string | null;
}): JSX.Element {
  const { Actions, noun } = board;
  const profile = accountHref(review.author.username);
  const hasRating = isRated(review.rating);

  return (
    <ReviewCard
      actions={
        <Actions id={id} review={review} title={title} viewerId={viewerId} />
      }
      content={review.content}
      date={review.updatedAt}
      dense={dense}
      fold={fold}
      href={profile}
      id={review.id}
      isSpoiler={review.isSpoiler}
      lead={
        <DockLink
          className="flex"
          href={profile}
          {...accountTip(review.author.username)}
        >
          <Avatar
            data-slot="avatar"
            name={review.author.displayName}
            src={review.author.avatarUrl}
            size={dense ? "xs" : "sm"}
          />
        </DockLink>
      }
      leadShape="avatar"
      marks={
        review.authorLiked ? (
          <LitTitleLike author={review.author.displayName} noun={noun} />
        ) : null
      }
      meta={own ? <ReviewMeta meta>You</ReviewMeta> : null}
      rating={review.rating}
      stars={hasRating ? <LitStars rating={review.rating} /> : null}
      title={review.author.displayName}
      titleProps={accountTip(review.author.username)}
    />
  );
}

function ReviewRow({
  index,
  ...entry
}: Titled & {
  index: number;
  review: MovieReview;
  viewerId: string | null;
}): JSX.Element {
  return (
    <DetailPart as="li" className={REVIEW_ROW} index={index} name="review">
      <ReviewEntry {...entry} />
    </DetailPart>
  );
}

type DigestSet = "popular" | "recent";

const DIGEST_SETS: Record<
  DigestSet,
  { icon: string; label: string; sort: MovieReviewSort | undefined }
> = {
  popular: {
    icon: "solar:heart-bold",
    label: "Popular",
    sort: "likes_desc",
  },
  recent: {
    icon: "solar:clock-circle-bold",
    label: "Recent",
    sort: undefined,
  },
};

const WALL_TOP_PX = 96;

function useDockSwitch(
  sets: readonly DigestSet[],
  value: DigestSet | undefined,
  choose: (key: DigestSet) => void,
) {
  const wall = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(false);
  const key = sets.join();

  useEffect(() => {
    const element = wall.current;
    if (!element) return;
    const middle = new IntersectionObserver(
      ([entry]) => setRead(entry?.isIntersecting ?? false),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    middle.observe(element);
    return () => middle.disconnect();
  }, [key]);

  const pick = useEffectEvent((next: string) => {
    choose(next as DigestSet);
    const { clock } = sharedEngine();
    clock.once("read", () =>
      clock.once("read", () => {
        const top = wall.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) scrollPage(window.scrollY + top - WALL_TOP_PX);
      }),
    );
  });

  useEffect(() => {
    const items = key
      .split(",")
      .filter(Boolean)
      .map((set) => ({ ...DIGEST_SETS[set as DigestSet], key: set }));
    setReviewsSwitch(
      read && value && items.length > 1
        ? { choose: (next) => pick(next), items, value }
        : null,
    );
  }, [key, read, value]);
  useEffect(() => () => setReviewsSwitch(null), []);

  return wall;
}

function AllReviews({
  href,
  total,
}: {
  href: string;
  total: number;
}): JSX.Element {
  const onClick = useDockLinkClick(href);
  return (
    <Button className="self-center" href={href} onClick={onClick} size="lg">
      All {total} reviews
    </Button>
  );
}

export function ReviewDigest({ board, id, title }: Titled): JSX.Element | null {
  const version = useReviewRefresh();
  const loaded = useLoad(`${id}:${version}`, () => loadDigest(board, id), {
    fallback: "",
    name: "Review digest",
    stale: true,
  });
  const [chosen, setChosen] = useState<DigestSet>("popular");
  const digest = loaded.status === "ready" ? loaded.data : null;
  const sets = (["popular", "recent"] as const).filter(
    (key) => digest && digest[key].length > 0,
  );
  const shown = sets.includes(chosen) ? chosen : sets[0];
  const wall = useDockSwitch(sets, shown, setChosen);

  if (!digest) return null;
  const { mine, total, viewerId } = digest;
  const reviews = [...(mine ? [mine] : []), ...(shown ? digest[shown] : [])];
  if (reviews.length === 0) return null;

  return (
    <DetailSection className="flex w-full min-w-0 flex-col" cue="digest">
      <div className="flex w-full flex-col gap-16" ref={wall}>
        <ReviewChorus
          headline={<Chapter note={total} title="Reviews" />}
          label={shown ? `${DIGEST_SETS[shown].label} reviews` : "Reviews"}
          voices={reviews.map((review) => ({
            card: (
              <ReviewEntry
                board={board}
                dense
                fold="tall"
                id={id}
                own={review === mine}
                review={review}
                title={title}
                viewerId={viewerId}
              />
            ),
            id: review.id,
            letters: lettersShown(review.content, review.isSpoiler),
          }))}
        />
        {total > 1 ? (
          <AllReviews
            href={board.href(id, {
              sort: shown ? DIGEST_SETS[shown].sort : undefined,
            })}
            total={total}
          />
        ) : null}
      </div>
    </DetailSection>
  );
}

function usePublishedPager({
  left,
  loading,
  more,
  stats,
}: {
  left: number;
  loading: boolean;
  more: () => void;
  stats: ReviewsPage["stats"] | null;
}): void {
  const latest = useRef(more);
  useEffect(() => {
    latest.current = more;
  });
  useEffect(() => {
    setReviewsPager(
      stats ? { left, loading, more: () => latest.current(), stats } : null,
    );
  }, [left, loading, stats]);
  useEffect(() => () => setReviewsPager(null), []);
}

export function ReviewsBoard({
  board,
  id,
  initialSort = "newest",
  title,
}: Titled & { initialSort?: MovieReviewSort }): JSX.Element {
  const [query, setQuery] = useState<ReviewsQuery>({
    filter: "all",
    sort: initialSort,
  });
  const { filter, sort } = query;
  const key = `${filter}:${sort}`;
  const [page, setPage] = useState<ReviewsPage | null>(null);
  const version = useReviewRefresh();
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;

    board
      .read(id, { filter, from: 0, limit: REVIEW_BOARD_FIRST, sort })
      .then((result) => {
        if (cancelled) return;
        if (result.success) {
          setPage({
            key,
            reviews: result.reviews,
            stats: result.stats,
            total: result.total,
            viewerId: result.viewerId,
          });
        } else {
          report("Reviews load", result.error);
        }
      })
      .catch((error) => report("Reviews load", error));

    return () => {
      cancelled = true;
    };
  }, [board, filter, id, key, sort, version]);

  const change = (patch: Partial<ReviewsQuery>) =>
    setQuery((current) => ({ ...current, ...patch }));

  const loadMore = () => {
    if (!page || loadingMore) return;
    setLoadingMore(true);
    board
      .read(id, {
        filter,
        from: page.reviews.length,
        limit: REVIEW_BOARD_MORE,
        sort,
      })
      .then((result) => {
        if (!result.success) {
          report("Reviews more", result.error);
          return;
        }
        setPage((current) => {
          if (!current || current.key !== key) return current;
          const seen = new Set(current.reviews.map((review) => review.id));
          return {
            ...current,
            reviews: [
              ...current.reviews,
              ...result.reviews.filter((review) => !seen.has(review.id)),
            ],
            total: result.total,
          };
        });
      })
      .catch((error) => report("Reviews more", error))
      .finally(() => setLoadingMore(false));
  };

  usePublishedPager({
    left: page ? page.total - page.reviews.length : 0,
    loading: loadingMore,
    more: loadMore,
    stats: page?.stats ?? null,
  });

  return (
    <DetailSection className="flex w-full flex-col" cue="board" hero>
      <div className="mb-6 grid w-full grid-cols-2 gap-3">
        <DetailPart className="min-w-0" name="control">
          <Select
            aria-label="Filter reviews"
            className="w-full min-w-0"
            onChange={(value) =>
              isMovieReviewFilter(value) && change({ filter: value })
            }
            items={MOVIE_REVIEW_FILTERS}
            value={filter}
          />
        </DetailPart>
        <DetailPart className="min-w-0" name="control">
          <Select
            aria-label="Sort reviews"
            className="w-full min-w-0"
            onChange={(value) =>
              isMovieReviewSort(value) && change({ sort: value })
            }
            items={REVIEW_SORT_OPTIONS}
            value={sort}
          />
        </DetailPart>
      </div>

      {page ? (
        <DetailSwap
          as="ul"
          className="flex flex-col"
          cue="reviews"
          id={page.key}
        >
          {page.reviews.length > 0 ? (
            page.reviews.map((review, index) => (
              <ReviewRow
                board={board}
                id={id}
                index={index}
                key={review.id}
                review={review}
                title={title}
                viewerId={page.viewerId}
              />
            ))
          ) : (
            <DetailPart
              as="li"
              className="py-10 text-center text-ui-md text-ui-foreground-muted"
              name="review"
            >
              {emptyReviewsMessage(filter)}
            </DetailPart>
          )}
        </DetailSwap>
      ) : (
        <div data-pending="" />
      )}
    </DetailSection>
  );
}

export function ReviewsHeader({
  href,
  logo = null,
  title,
}: {
  href: string;
  logo?: ReactNode;
  title: string;
}): JSX.Element {
  return (
    <DockLink
      aria-label={`Back to ${title}`}
      className="flex flex-col items-center [--touch-kids:none] hover:opacity-80"
      href={href}
    >
      {logo ? (
        <h1 className="flex justify-center">{logo}</h1>
      ) : (
        <DetailBloom
          as="h1"
          className={marqueeClass(title, TITLE_LIMITS)}
          part="title"
          text={title}
        />
      )}
    </DockLink>
  );
}
