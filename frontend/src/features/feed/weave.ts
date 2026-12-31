import type { HomeReview } from "@guffin/shared/features/home/model";
import type {
  FeedExtras,
  FriendsTitle,
} from "@guffin/shared/features/posts/model";

export type SideSection = "friends" | "members" | "topics";

export type Insert =
  | { kind: "friends"; title: FriendsTitle }
  | { kind: "review"; review: HomeReview }
  | { kind: "side"; section: SideSection };

const FIRST_LINE = 3;

const LINE_EVERY = 5;

const FRIENDS_IN_LINES = 2;

const SIDE_FRIENDS_MIN = 2;

const SIDE_FRIENDS_MAX = 4;

const SIDE_AT = { friends: 12, members: 2, topics: 7 } as const;

export function sideFriends(
  friends: readonly FriendsTitle[],
  lines: boolean,
): FriendsTitle[] {
  const from = lines ? FRIENDS_IN_LINES : 0;
  const left = friends.slice(from, from + SIDE_FRIENDS_MAX);
  return left.length >= SIDE_FRIENDS_MIN ? left : [];
}

function linesOf({ friends, reviews }: FeedExtras): Insert[] {
  const atSide = new Set(sideFriends(friends, true));
  const said = friends.filter((title) => !atSide.has(title));
  return Array.from(
    { length: Math.max(reviews.length, said.length) },
    (_, i) => [
      ...(reviews[i] ? [{ kind: "review" as const, review: reviews[i] }] : []),
      ...(said[i] ? [{ kind: "friends" as const, title: said[i] }] : []),
    ],
  ).flat();
}

export function countOnTop(
  shown: readonly string[],
  first: readonly string[],
): number {
  const known = new Set(first);
  return Math.max(
    0,
    shown.findIndex((id) => known.has(id)),
  );
}

export function weave({
  ended,
  extras,
  hasMembers,
  lines,
  posts,
}: {
  ended: boolean;
  extras: FeedExtras;
  hasMembers: boolean;
  lines: boolean;
  posts: number;
}): Map<number, Insert[]> {
  const placed = new Map<number, Insert[]>();
  const put = (wanted: number, insert: Insert) => {
    if (wanted >= posts && !ended) return;
    const index = Math.min(wanted, posts - 1);
    placed.set(index, [...(placed.get(index) ?? []), insert]);
  };
  const side = (section: SideSection) =>
    put(SIDE_AT[section], { kind: "side", section });
  if (hasMembers) side("members");
  if (extras.topics.titles.length > 0) side("topics");
  if (sideFriends(extras.friends, lines).length > 0) side("friends");
  if (lines)
    linesOf(extras).forEach((insert, i) =>
      put(FIRST_LINE + i * LINE_EVERY, insert),
    );
  return placed;
}

export function friendsLine({ faces, friends, title }: FriendsTitle): string {
  const [first, second] = faces;
  const who =
    friends === 2 && second
      ? `${first!.displayName} and ${second.displayName}`
      : `${first!.displayName} and ${friends - 1} others`;
  return `${who} watched ${title} this week`;
}
