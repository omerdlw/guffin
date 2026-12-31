import { type CSSProperties, type JSX, useState } from "react";
import { useDockActions } from "@omerdlw/core/dock";
import { cn, MASK_KEEP, MOVIE_HERO, LABEL } from "@/design/tokens";
import { useAuth } from "@/features/auth/provider";
import { RatingStars } from "@/features/reviews/rating";
import { Part } from "@/motion/choreography/stage";
import { pluralize } from "@guffin/shared/lib/format";
import { defineQuery, useQuery } from "@omerdlw/core/data";
import { Avatar } from "@omerdlw/ui-sdk";
import { SOCIAL_EVENTS } from "./client.model";
import { REVIEW_EVENTS } from "@guffin/shared/features/reviews/model";
import { accountHref, reviewHref } from "@guffin/shared/lib/site";
import { getSocialProofAction } from "./actions";
import type {
  Friend,
  SocialPerson,
  SocialProof as Proof,
} from "@guffin/shared/features/follows/model";
import { defineSurface } from "@/design/dock/define";
import {
  GROUP_HIGHLIGHT,
  groupRowVariants,
  SURFACE_GROUP,
  SURFACE_META,
  SURFACE_PANEL,
  SURFACE_SCROLL,
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
} from "@/design/dock/surface";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { Icon } from "@/design/primitives/icon";
import { SurfaceTabs } from "@/design/dock/header";
import { DockLink } from "@/design/dock/link";
import { LoadMoreSentinel } from "@/design/primitives/load-more";
import { tipProps } from "@/design/primitives/tip";

type ProofTab = "all" | "watched" | "liked" | "watchlist" | "reviews";

interface SocialProofSurfaceData {
  id: number;
  media: "movie" | "series";
  proof: Proof;
  title: string;
}

const DRAWN_AT_ONCE = 40;

const AVATAR_OVERLAP = 0.3;

const AVATAR_CUTOUT_GAP = 2;

const othersLabel = (count: number) =>
  `${count} ${count === 1 ? "other" : "others"}`;

function formatNames(
  names: readonly string[],
  shown = 2,
  total = names.length,
): string {
  const hidden = total - Math.min(names.length, shown);
  if (hidden > 0) {
    return `${names.slice(0, shown).join(", ")} and ${othersLabel(hidden)}`;
  }
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const TAB_MATCHES: Record<ProofTab, (friend: Friend) => boolean> = {
  all: () => true,
  liked: (friend) => friend.liked,
  reviews: (friend) => friend.reviewed,
  watched: (friend) => friend.watched,
  watchlist: (friend) => friend.watchlisted,
};

function describeProof(proof: Proof): {
  details: string;
  headline: string;
} {
  const { counts, friends } = proof;
  const namesOf = (pick: (friend: Friend) => boolean) =>
    friends.filter(pick).map((friend) => friend.displayName);

  let headline: string;
  let lead: "liked" | "watched" | "watchlist";
  if (counts.watched > 0) {
    headline = `${formatNames(namesOf((friend) => friend.watched))} watched this`;
    lead = "watched";
  } else if (counts.watchlist > 0) {
    const names = namesOf((friend) => friend.watchlisted);
    headline = `${formatNames(names)} ${names.length === 1 ? "wants" : "want"} to watch this`;
    lead = "watchlist";
  } else {
    headline = `${formatNames(namesOf((friend) => friend.liked))} liked this`;
    lead = "liked";
  }

  const details: string[] = [];
  if (lead !== "liked" && counts.liked > 0) {
    details.push(`${counts.liked} liked`);
  }
  if (counts.reviews > 0) {
    details.push(pluralize(counts.reviews, "review"));
  }
  if (lead !== "watchlist" && counts.watchlist > 0) {
    details.push(`${counts.watchlist} to watch`);
  }
  if (proof.averageRating !== null) {
    details.push(`★ ${proof.averageRating.toFixed(1)} average`);
  }

  return { details: details.join(" · "), headline };
}

function cutout(size: number): CSSProperties {
  const overlap = Math.round(size * AVATAR_OVERLAP);
  const mask = `radial-gradient(circle at ${overlap - size / 2}px 50%, transparent ${size / 2 + AVATAR_CUTOUT_GAP}px, ${MASK_KEEP} ${size / 2 + AVATAR_CUTOUT_GAP + 0.5}px)`;
  return { WebkitMaskImage: mask, maskImage: mask };
}

export function AvatarStack({
  max = 4,
  people,
  size = 28,
}: {
  max?: number;
  people: readonly SocialPerson[];
  size?: number;
}): JSX.Element {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center">
      {people.slice(0, max).map((person, index) => (
        <Avatar
          data-slot="avatar"
          key={person.id}
          name={person.displayName}
          src={person.avatarUrl}
          style={
            {
              "--i": index,
              fontSize: size * 0.4,
              height: size,
              marginLeft: index === 0 ? 0 : -Math.round(size * AVATAR_OVERLAP),
              width: size,
              zIndex: max - index,
              ...(index === 0 ? null : cutout(size)),
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

const socialProofSurface = defineSurface<{ data: SocialProofSurfaceData }>({
  component: SocialProofSurface,
  description: ({ data }) => data.title,
  icon: "solar:users-group-rounded-bold",
  title: "People you follow",
});

interface Verdict {
  key: string;
  label: string;
  range?: string;
  take: (friend: Friend) => boolean;
}

const rated = (friend: Friend, min: number, max: number) =>
  friend.rating !== null && friend.rating >= min && friend.rating <= max;

const VERDICTS: readonly Verdict[] = [
  {
    key: "loved",
    label: "Loved it",
    range: "4½–5",
    take: (friend) => rated(friend, 4.5, 5),
  },
  {
    key: "liked",
    label: "Liked it",
    range: "3½–4",
    take: (friend) => rated(friend, 3.5, 4.49),
  },
  {
    key: "mixed",
    label: "Mixed",
    range: "2½–3",
    take: (friend) => rated(friend, 2.5, 3.49),
  },
  {
    key: "disliked",
    label: "Didn't like it",
    range: "½–2",
    take: (friend) => rated(friend, 0, 2.49),
  },
  {
    key: "seen",
    label: "Watched",
    take: (friend) =>
      friend.rating === null &&
      (friend.watched || friend.liked || friend.reviewed),
  },
  {
    key: "waiting",
    label: "Want to watch",
    take: (friend) =>
      friend.rating === null &&
      !friend.watched &&
      !friend.liked &&
      !friend.reviewed &&
      friend.watchlisted,
  },
];

const VERDICT_TONE: Record<string, string> = {
  disliked: "bg-ui-primary/25",
  liked: "bg-ui-primary/60",
  loved: "bg-ui-primary",
  mixed: "bg-ui-primary/40",
  seen: "bg-ui-control-active",
  waiting: "bg-ui-control-hover",
};

function ProofPulse({ proof }: { proof: Proof }): JSX.Element {
  const slices = VERDICTS.map((verdict) => ({
    ...verdict,
    count: proof.friends.filter(verdict.take).length,
  })).filter((slice) => slice.count > 0);
  const average = proof.averageRating;

  return (
    <SurfacePart
      className={cn(SURFACE_PANEL, "flex items-center gap-4 p-4")}
      name="item"
    >
      <span className="flex shrink-0 flex-col items-center gap-1">
        <span className="text-heading text-ui-foreground tabular-nums">
          {average !== null ? average.toFixed(1) : proof.friends.length}
        </span>
        {average !== null ? (
          <RatingStars rating={average} size={9} />
        ) : (
          <span className="text-ui-xs text-ui-foreground-muted">
            {proof.friends.length === 1 ? "friend" : "friends"}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="h-10 w-(--hairline) shrink-0 bg-ui-border"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2.5">
        <span className="flex h-2 w-full gap-1">
          {slices.map((slice, index) => (
            <span
              className="h-full min-w-2"
              key={slice.key}
              style={{ flexGrow: slice.count }}
            >
              <SurfacePart
                className={cn(
                  "size-full rounded-full",
                  VERDICT_TONE[slice.key],
                )}
                index={index}
                name="meter"
              />
            </span>
          ))}
        </span>
        <span className="grid grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))] gap-x-3 gap-y-1">
          {slices.map((slice) => (
            <span
              className="flex items-center gap-1.5 whitespace-nowrap text-ui-sm text-ui-foreground-muted tabular-nums"
              key={slice.key}
            >
              <span
                className={cn("size-1.5 rounded-full", VERDICT_TONE[slice.key])}
              />
              {slice.label}
              <span className="font-medium text-ui-foreground-muted tabular-nums">
                {slice.count}
              </span>
            </span>
          ))}
        </span>
      </span>
    </SurfacePart>
  );
}

const SIGNAL_INK = "text-ui-foreground-muted";

function FriendRow({
  close,
  friend,
  review,
}: {
  close: () => void;
  friend: Friend;
  review: string;
}): JSX.Element {
  const highlight = useHighlight(friend.id, GROUP_HIGHLIGHT);
  return (
    <li className={groupRowVariants()} {...highlight.props}>
      {highlight.node}
      <DockLink
        className={`relative z-10 flex min-w-0 flex-1 items-center gap-3 ${SURFACE_TILE_INNER}`}
        href={accountHref(friend.username)}
        onNavigated={close}
      >
        <Avatar
          className="rounded-tile!"
          name={friend.displayName}
          src={friend.avatarUrl}
        />
        <span className={SURFACE_TEXT}>
          <span className={SURFACE_TITLE}>{friend.displayName}</span>
          <span className={SURFACE_META}>@{friend.username}</span>
        </span>
      </DockLink>

      <span className="relative z-10 flex shrink-0 items-center gap-2.5">
        {friend.rating !== null ? (
          <RatingStars rating={friend.rating} size={12} />
        ) : null}
        {friend.liked ? (
          <span className="text-liked" {...tipProps("Liked")}>
            <Icon aria-label="Liked" icon="solar:heart-bold" size={15} />
          </span>
        ) : null}
        {friend.reviewed ? (
          <DockLink
            {...tipProps("Read review", { kind: "control" })}
            aria-label={`Read ${friend.displayName}'s review`}
            className={cn(
              "center -m-1 size-ui-xs rounded-ui-xs hover:bg-ui-control-hover hover:text-ui-foreground",
              SIGNAL_INK,
            )}
            href={review}
            onNavigated={close}
          >
            <Icon icon="solar:chat-round-bold" size={15} />
          </DockLink>
        ) : null}
      </span>
    </li>
  );
}

function SocialProofSurface({
  data,
}: {
  data: SocialProofSurfaceData;
}): JSX.Element {
  const { closeSurface } = useDockActions();
  const close = () => closeSurface?.();
  const { counts, friends } = data.proof;
  const [tab, setTab] = useState<ProofTab>("all");

  const tabs = [
    { count: friends.length, key: "all", label: "All" },
    { count: counts.watched, key: "watched", label: "Watched" },
    { count: counts.liked, key: "liked", label: "Liked" },
    { count: counts.watchlist, key: "watchlist", label: "To watch" },
    { count: counts.reviews, key: "reviews", label: "Reviews" },
  ].filter((item) => item.key === "all" || item.count > 0) as {
    count: number;
    key: ProofTab;
    label: string;
  }[];

  const visible = friends.filter(TAB_MATCHES[tab]);
  const groups = VERDICTS.map((verdict) => ({
    ...verdict,
    people: visible
      .filter(verdict.take)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
  })).filter((group) => group.people.length > 0);

  const [drawn, setDrawn] = useState({ count: DRAWN_AT_ONCE, tab });
  const count = drawn.tab === tab ? drawn.count : DRAWN_AT_ONCE;
  const drawMore = () => setDrawn({ count: count + DRAWN_AT_ONCE, tab });

  const shown = groups.flatMap((group, index) => {
    const before = groups
      .slice(0, index)
      .reduce((total, { people }) => total + people.length, 0);
    const people = group.people.slice(0, Math.max(0, count - before));
    return people.length > 0 ? [{ ...group, people }] : [];
  });

  return (
    <SurfaceStage>
      {tabs.length > 2 ? (
        <SurfaceTabs
          items={tabs}
          label="Filter by what they did"
          onChange={setTab}
          value={tab}
        />
      ) : null}
      <div className={SURFACE_STACK}>
        <ProofPulse proof={data.proof} />

        <SurfaceSwap cue="rows" id={tab}>
          <div
            className={`${SURFACE_SCROLL} flex max-h-scroll-sm flex-col gap-4`}
          >
            {shown.map((group, index) => (
              <SurfacePart
                className="flex flex-col gap-2"
                index={index}
                key={group.key}
                name="row"
              >
                <p
                  className={cn(
                    LABEL,
                    "flex gap-1.5 px-2 text-ui-foreground-muted",
                  )}
                >
                  {group.label}
                  {group.range ? (
                    <span className="text-ui-foreground-muted">
                      · {group.range}
                    </span>
                  ) : null}
                </p>
                <HighlightGroup className={SURFACE_GROUP}>
                  <ul className="flex flex-col">
                    {group.people.map((friend) => (
                      <FriendRow
                        close={close}
                        friend={friend}
                        key={friend.id}
                        review={reviewHref(
                          data.media,
                          data.id,
                          friend.username,
                        )}
                      />
                    ))}
                  </ul>
                </HighlightGroup>
              </SurfacePart>
            ))}
            {count < visible.length ? (
              <LoadMoreSentinel key={count} onVisible={drawMore} />
            ) : null}
          </div>
        </SurfaceSwap>
      </div>
    </SurfaceStage>
  );
}

const socialProofQuery = defineQuery({
  name: "social-proof",
  load: ({
    id,
    media,
  }: {
    id: number;
    media: "movie" | "series";
    userId: string;
  }) => getSocialProofAction(media, id),
  staleMs: 0,
  invalidateOn: [SOCIAL_EVENTS.FOLLOW_CHANGE, REVIEW_EVENTS.CHANGE],
});

export function SocialProof({
  id,
  index,
  media,
  part = "proof",
  title,
}: {
  id: number;
  index?: number;
  media: "movie" | "series";
  part?: string;
  title: string;
}): JSX.Element | null {
  const auth = useAuth();
  const { openSurface } = useDockActions();
  const userId = auth.isAuthenticated ? (auth.user?.id ?? null) : null;
  const loaded = useQuery(
    socialProofQuery,
    userId ? { id, media, userId } : null,
  );

  if (!userId) return null;
  const proof = loaded.data?.success ? (loaded.data.proof ?? null) : null;
  const summary =
    proof && proof.friends.length > 0 ? describeProof(proof) : null;
  if (!proof || !summary)
    return <span aria-hidden="true" className={MOVIE_HERO.proofGhost} />;

  return (
    <Part className="min-w-0 max-w-full" index={index} name={part}>
      <button
        className={MOVIE_HERO.proofLine}
        onClick={() =>
          void openSurface(
            socialProofSurface({ data: { id, media, proof, title } }),
          )
        }
        title={summary.details || undefined}
        type="button"
      >
        <span className={MOVIE_HERO.proofBody}>
          <AvatarStack people={proof.friends} size={24} />
          <span className="truncate">{summary.headline}</span>
          <Icon
            className={MOVIE_HERO.proofArrow}
            icon="solar:alt-arrow-right-linear"
            size={14}
          />
        </span>
      </button>
    </Part>
  );
}
