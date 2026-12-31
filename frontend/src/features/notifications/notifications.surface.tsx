import {
  type CSSProperties,
  memo,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { useGlobalEvent, useStore } from "@omerdlw/core/hooks";
import { Button } from "@omerdlw/ui-sdk";
import { cn, LABEL, MASK_KEEP, SWELL_CLIP } from "@/design/tokens";
import { useAuth } from "@/features/auth/provider";
import { AccountAvatarImage, AvatarTile } from "@/features/account/avatar";
import { SOCIAL_EVENTS } from "@/features/follows/client.model";
import { parseDate } from "@guffin/shared/lib/format";
import { accountHref } from "@guffin/shared/lib/site";
import {
  deleteAllNotifications,
  deleteNotification,
  fetchNotifications,
  markAllAsRead,
  markAsRead,
} from "./api";
import { changes, hold, make, withChanges } from "./changes";
import {
  type NotificationItem,
  NOTIFICATIONS_ICON,
  NOTIFICATIONS_TITLE,
  likedPost,
} from "./model";
import { defineSurface } from "@/design/dock/define";
import {
  GROUP_HIGHLIGHT,
  groupRowVariants,
  ROW_REVEAL,
  SURFACE_META,
  SURFACE_GROUP,
  SURFACE_SCROLL,
  SURFACE_TEXT,
  SURFACE_TILE_INNER,
  SURFACE_TITLE,
  SurfaceLoading,
  SurfacePart,
  SurfaceStage,
  SurfaceSwap,
  useSurfaceSearch,
  SurfaceMessage,
} from "@/design/dock/surface";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { Icon } from "@/design/primitives/icon";
import { LoadMoreSentinel } from "@/design/primitives/load-more";
import {
  SurfaceHeaderAction,
  SurfaceHeaderActions,
  SurfaceTabs,
} from "@/design/dock/header";
import { DockLink } from "@/design/dock/link";
import { tipProps } from "@/design/primitives/tip";

type NotificationFilter = "all" | "unread";

type NotificationRowAction = (item: NotificationItem) => void;

interface NotificationFeed {
  items: NotificationItem[];
  status: "failed" | "loading" | "ready";
}

const NOTIFICATION_ICONS: Record<string, string> = {
  FOLLOW_ACCEPTED: "solar:user-check-bold",
  FOLLOW_REQUEST: "solar:user-plus-bold",
  MENTION: "solar:mention-circle-bold",
  NEW_EPISODE: "solar:tv-bold",
  NEW_FOLLOWER: "solar:user-plus-bold",
  POST_REMOVED: "solar:trash-bin-trash-bold",
  RELEASE: "solar:calendar-mark-bold",
  SYSTEM_ANNOUNCEMENT: "solar:info-circle-bold",
};

const KIND_TONE = {
  follow: "bg-ui-foreground text-ui-primary-foreground",
  like: "bg-liked text-ui-primary-foreground",
  talk: "bg-listed text-ui-primary-foreground",
} as const;

const NOTIFICATION_KINDS: Record<
  string,
  { icon: string; tone: keyof typeof KIND_TONE }
> = {
  FOLLOW_ACCEPTED: { icon: "solar:user-check-bold", tone: "follow" },
  FOLLOW_REQUEST: { icon: "solar:user-plus-bold", tone: "follow" },
  LIST_COMMENT: { icon: "solar:chat-round-bold", tone: "talk" },
  LIST_LIKE: { icon: "solar:heart-bold", tone: "like" },
  MENTION: { icon: "solar:mention-circle-bold", tone: "talk" },
  NEW_FOLLOWER: { icon: "solar:user-plus-bold", tone: "follow" },
  POST_LIKE: { icon: "solar:heart-bold", tone: "like" },
  POST_REPLY: { icon: "solar:chat-round-bold", tone: "talk" },
  REVIEW_LIKE: { icon: "solar:heart-bold", tone: "like" },
  REVIEW_REPLY: { icon: "solar:chat-round-bold", tone: "talk" },
};

const OPENS_SUBJECT = new Set([
  "MENTION",
  "NEW_EPISODE",
  "POST_LIKE",
  "POST_REPLY",
  "RELEASE",
  "REVIEW_REPLY",
]);

const DRAWN_AT_ONCE = 30;

const AVATAR = 40;
const BADGE = 20;
const BADGE_GAP = 2;
const BADGE_SPILL = 3;
const BADGE_CENTRE = BADGE / 2 - BADGE_SPILL;
const BADGE_CUT: CSSProperties = (() => {
  const mask = `radial-gradient(circle at calc(100% - ${BADGE_CENTRE}px) calc(100% - ${BADGE_CENTRE}px), transparent ${BADGE / 2 + BADGE_GAP}px, ${MASK_KEEP} ${BADGE / 2 + BADGE_GAP + 0.5}px)`;
  return { WebkitMaskImage: mask, maskImage: mask };
})();

const NOTIFICATION_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});

function formatNotificationAge(value: string): string {
  const date = parseDate(value);
  if (!date) return "";
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return NOTIFICATION_DATE_FORMAT.format(date);
}

const DAY_MS = 86_400_000;

function periodOf(value: string): string {
  const at = parseDate(value)?.getTime() ?? 0;
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return "Today";
  return at >= midnight - 6 * DAY_MS ? "This week" : "Earlier";
}

function byPeriod(items: readonly NotificationItem[]) {
  const groups: { items: NotificationItem[]; period: string }[] = [];
  for (const item of items) {
    const period = periodOf(item.created_at);
    const last = groups.at(-1);
    if (last?.period === period) last.items.push(item);
    else groups.push({ items: [item], period });
  }
  return groups;
}

function notificationHeadline({
  actor,
  payload,
  type,
}: NotificationItem): string {
  if (actor) return actor.display_name || actor.username || "Anonymous User";
  if (type === "POST_REMOVED") return "Your post was removed";
  if (type === "SYSTEM_ANNOUNCEMENT") {
    return payload?.title || "System Announcement";
  }
  return payload?.title || "Notification";
}

const SUMMARIES: Record<
  string,
  (payload: NotificationItem["payload"], subject?: string) => string
> = {
  FOLLOW_ACCEPTED: () => "Accepted your follow request",
  FOLLOW_REQUEST: () => "Requested to follow you",
  MENTION: (_, subject) =>
    subject ? `Mentioned you in ${subject}` : "Mentioned you",
  NEW_EPISODE: (payload) => payload?.message || "A new episode is out",
  NEW_FOLLOWER: () => "Started following you",
  POST_LIKE: likedPost,
  POST_REMOVED: () => "It broke the rules of Guffin",
  POST_REPLY: () => "Replied to your post",
  RELEASE: (payload) => payload?.message || "Out today",
  SYSTEM_ANNOUNCEMENT: (payload) => payload?.message || "System announcement",
};

function notificationSummary({ payload, type }: NotificationItem): string {
  const subject = payload?.subjectTitle || payload?.targetTitle;
  const summary = SUMMARIES[type];
  if (summary) return summary(payload, subject);
  const message = payload?.message || "Interacted with you";
  return subject ? `${message} in ${subject}` : message;
}

function replyFocus(notification: NotificationItem): string | undefined {
  const href = notification.payload?.subjectHref;
  const from = notification.actor?.username;
  if (
    !href ||
    !from ||
    notification.type !== "REVIEW_REPLY" ||
    !href.includes("?review=") ||
    href.includes("reply=")
  )
    return href;
  return `${href}&from=${encodeURIComponent(from)}`;
}

const NotificationRow = memo(function NotificationRow({
  notification,
  onDelete,
  onMarkRead,
  onNavigate,
  onOpen,
}: {
  notification: NotificationItem;
  onDelete: NotificationRowAction;
  onMarkRead: NotificationRowAction;
  onNavigate?: () => void;
  onOpen: NotificationRowAction;
}) {
  const { actor } = notification;
  const highlight = useHighlight(notification.id);
  const subject = OPENS_SUBJECT.has(notification.type)
    ? replyFocus(notification)
    : undefined;
  const href =
    subject?.startsWith("/") && !subject.startsWith("//")
      ? subject
      : actor
        ? accountHref(actor.username || actor.id)
        : null;
  const headline = notificationHeadline(notification);
  const age = formatNotificationAge(notification.created_at);

  const kind = NOTIFICATION_KINDS[notification.type];

  const content: ReactNode = (
    <>
      <span className="relative shrink-0" style={{ width: AVATAR }}>
        <span className="block" style={kind && actor ? BADGE_CUT : undefined}>
          <AvatarTile>
            {actor ? (
              <AccountAvatarImage
                account={{
                  avatarUrl: actor.avatar_url,
                  displayName: actor.display_name,
                  username: actor.username,
                }}
                alt={headline}
              />
            ) : (
              <div className="center size-full text-ui-foreground-muted">
                <Icon
                  icon={
                    NOTIFICATION_ICONS[notification.type] ?? NOTIFICATIONS_ICON
                  }
                  size={20}
                />
              </div>
            )}
          </AvatarTile>
        </span>
        {kind && actor ? (
          <span
            aria-hidden="true"
            className={cn("center absolute rounded-full", KIND_TONE[kind.tone])}
            style={{
              bottom: -BADGE_SPILL,
              height: BADGE,
              right: -BADGE_SPILL,
              width: BADGE,
            }}
          >
            <Icon icon={kind.icon} size={12} />
          </span>
        ) : null}
      </span>
      <div className={`${SURFACE_TEXT} h-full`}>
        <span
          className={cn(
            SURFACE_TITLE,
            notification.read && "font-medium text-ui-foreground-muted",
          )}
        >
          {headline}
        </span>
        <span
          className={cn(
            SURFACE_META,
            "pointer-coarse:line-clamp-2 pointer-coarse:whitespace-normal",
          )}
        >
          {notificationSummary(notification)}
        </span>
      </div>
    </>
  );

  return (
    <div
      className={groupRowVariants({
        className:
          "group/user justify-between [contain-intrinsic-size:auto_56px] [content-visibility:auto]",
      })}
      {...highlight.props}
    >
      {href ? (
        <DockLink
          className={`relative z-10 flex h-full min-w-0 flex-1 items-center gap-3 ${SURFACE_TILE_INNER}`}
          href={href}
          onClickCapture={() => onOpen(notification)}
          onNavigated={onNavigate}
        >
          {content}
        </DockLink>
      ) : (
        <div className="relative z-10 flex h-full min-w-0 flex-1 items-center gap-3">
          {content}
        </div>
      )}

      <div className="relative z-10 grid shrink-0 items-center justify-items-end *:col-start-1 *:row-start-1 pointer-coarse:flex pointer-coarse:gap-1">
        <span className="flex items-center gap-2 pe-2 text-ui-sm text-ui-foreground-muted tabular-nums pointer-fine:group-hover/user:opacity-0 pointer-fine:group-has-focus-visible/user:opacity-0">
          {age}
          {notification.read ? null : (
            <span
              aria-label="Unread"
              className="size-2 shrink-0 rounded-full bg-ui-primary"
              role="img"
            />
          )}
        </span>
        <span
          className={cn(
            ROW_REVEAL,
            "flex items-center gap-0.5 text-ui-foreground-muted",
          )}
        >
          {notification.read ? null : (
            <Button
              {...tipProps("Mark as read", { kind: "control" })}
              aria-label="Mark as read"
              className={SURFACE_TILE_INNER}
              icon
              intent="ghost"
              size="md"
              onClick={() => onMarkRead(notification)}
            >
              <Icon icon="solar:check-bold" size={18} />
            </Button>
          )}
          <Button
            {...tipProps("Delete", { kind: "control" })}
            aria-label="Delete notification"
            className={SURFACE_TILE_INNER}
            icon
            intent="ghost"
            size="md"
            onClick={() => onDelete(notification)}
          >
            <Icon icon="solar:trash-bin-trash-bold" size={18} />
          </Button>
        </span>
      </div>
    </div>
  );
});

const readBy = (ids: ReadonlySet<string>) => (item: NotificationItem) =>
  ids.has(item.id) && !item.read ? { ...item, read: true } : item;

const goneBy = (ids: ReadonlySet<string>) => (item: NotificationItem) =>
  ids.has(item.id) ? null : item;

const oneLess =
  ({ read }: NotificationItem) =>
  (unread: number) =>
    read ? unread : unread - 1;

const idsOf = (items: readonly NotificationItem[]) =>
  new Set(items.map(({ id }) => id));

const markRead =
  (failure?: string): NotificationRowAction =>
  (item) => {
    if (item.read) return;
    void make({
      counts: oneLess(item),
      failure,
      save: () => markAsRead(item.id),
      shows: readBy(idsOf([item])),
    });
  };

const markOpened = markRead();
const markOne = markRead("Couldn't update this notification. Please try again");

const remove: NotificationRowAction = (item) =>
  hold(
    {
      counts: oneLess(item),
      failure: "Couldn't delete this notification. Please try again",
      save: () => deleteNotification(item.id),
      shows: goneBy(idsOf([item])),
    },
    "Notification deleted",
  );

const latestOf = (items: readonly NotificationItem[]) =>
  items[0]?.created_at ?? "";

const markAllRead = (items: readonly NotificationItem[]) =>
  hold(
    {
      counts: () => 0,
      failure: "Couldn't update your notifications. Please try again",
      save: () => markAllAsRead(latestOf(items)),
      shows: readBy(idsOf(items)),
    },
    "All marked as read",
  );

const removeAll = (items: readonly NotificationItem[]) =>
  hold(
    {
      counts: () => 0,
      failure: "Couldn't delete your notifications. Please try again",
      save: () => deleteAllNotifications(latestOf(items)),
      shows: goneBy(idsOf(items)),
    },
    "All notifications deleted",
  );

function useNotificationFeed(signedIn: boolean, ready: boolean) {
  const [feed, setFeed] = useState<NotificationFeed>({
    items: [],
    status: !ready || signedIn ? "loading" : "ready",
  });
  const made = useStore(changes);

  const load = () =>
    fetchNotifications().then(
      (items) => setFeed({ items, status: "ready" }),
      () =>
        setFeed((current) =>
          current.items.length > 0 ? current : { ...current, status: "failed" },
        ),
    );

  const loadOnSignIn = useEffectEvent(load);
  useEffect(() => {
    if (signedIn) void loadOnSignIn();
  }, [signedIn]);

  useGlobalEvent(
    SOCIAL_EVENTS.NOTIFICATION_CHANGE,
    () => {
      if (signedIn) void load();
    },
    { debounceMs: 150 },
  );

  const retry = () => {
    setFeed((current) => ({ ...current, status: "loading" }));
    void load();
  };

  return {
    items: withChanges(feed.items, made),
    retry,
    status: feed.status,
  };
}

function NotificationList({
  filter,
  notifications,
  query,
  onClose,
  onRetry,
  status,
}: {
  filter: NotificationFilter;
  notifications: readonly NotificationItem[];
  onClose?: () => void;
  onRetry: () => void;
  query: string;
  status: NotificationFeed["status"];
}) {
  const view = `${filter}:${query}`;
  const [drawn, setDrawn] = useState({ count: DRAWN_AT_ONCE, view });
  const count = drawn.view === view ? drawn.count : DRAWN_AT_ONCE;
  const drawMore = () => setDrawn({ count: count + DRAWN_AT_ONCE, view });

  if (status === "loading") return <SurfaceLoading />;

  if (status === "failed") {
    return (
      <SurfaceMessage
        action={<Button onClick={onRetry}>Try again</Button>}
        icon="solar:danger-bold"
        title="Couldn't load notifications"
      />
    );
  }

  if (notifications.length === 0 && query) {
    return (
      <SurfaceMessage
        description={`Nothing matches “${query}”`}
        icon="solar:magnifer-linear"
        title="No results"
      />
    );
  }

  if (notifications.length === 0) {
    const unreadOnly = filter === "unread";
    return (
      <SurfaceMessage
        description={
          unreadOnly
            ? "You are all caught up"
            : "New followers and activity will appear here"
        }
        icon="solar:bell-bold"
        title={unreadOnly ? "No unread notifications" : "No notifications yet"}
      />
    );
  }

  return (
    <div className={`${SURFACE_SCROLL} max-h-scroll-sm w-full touch-pan-y`}>
      <SurfaceSwap cue="rows" id={filter}>
        <SurfacePart name="row">
          <HighlightGroup className={SURFACE_GROUP} sheet={GROUP_HIGHLIGHT}>
            {byPeriod(notifications.slice(0, count)).map(
              ({ items, period }) => (
                <section
                  aria-label={period}
                  className="not-first:mt-3"
                  key={period}
                >
                  <p
                    className={cn(LABEL, "px-2 pb-1 text-ui-foreground-muted")}
                  >
                    {period}
                  </p>
                  {items.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onDelete={remove}
                      onMarkRead={markOne}
                      onNavigate={onClose}
                      onOpen={markOpened}
                    />
                  ))}
                </section>
              ),
            )}
            {count < notifications.length ? (
              <LoadMoreSentinel key={count} onVisible={drawMore} />
            ) : null}
          </HighlightGroup>
        </SurfacePart>
      </SurfaceSwap>
    </div>
  );
}

const notificationText = (item: NotificationItem) =>
  `${notificationHeadline(item)} ${notificationSummary(item)} ${item.actor?.username ?? ""}`;

function NotificationsSurface({ close }: { close?: () => void }) {
  const auth = useAuth();
  const signedIn = auth.isReady && auth.isAuthenticated;
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const { items, retry, status } = useNotificationFeed(signedIn, auth.isReady);

  const unread = items.filter((item) => !item.read);
  const visible = filter === "unread" ? unread : items;

  const search = useSurfaceSearch(visible, notificationText, items.length);
  const query = search.searching ? search.query.trim() : "";
  const showSearch = search.enabled && status === "ready";
  const view =
    status !== "ready"
      ? status
      : search.matches.length > 0
        ? "list"
        : query
          ? "none"
          : `empty-${filter}`;

  return (
    <SurfaceStage className={`flex flex-col ${SWELL_CLIP}`}>
      {items.length > 0 ? (
        <SurfaceHeaderActions>
          <SurfaceHeaderAction
            disabled={unread.length === 0}
            icon="solar:check-read-bold"
            label="Mark all as read"
            onClick={() => markAllRead(items)}
            text
          />
          <SurfaceHeaderAction
            icon="solar:trash-bin-trash-bold"
            label="Delete all"
            onClick={() => removeAll(items)}
            text
          />
        </SurfaceHeaderActions>
      ) : null}
      <SurfaceTabs
        items={[
          { count: items.length, key: "all", label: "All" },
          { count: unread.length, key: "unread", label: "Unread" },
        ]}
        label="Filter notifications"
        onChange={setFilter}
        search={
          showSearch
            ? {
                label: "Search notifications",
                onChange: search.setQuery,
                value: search.query,
              }
            : null
        }
        value={filter}
      />
      <SurfaceSwap cue="items" id={view}>
        <NotificationList
          filter={filter}
          notifications={search.matches}
          query={query}
          onClose={close}
          onRetry={retry}
          status={status}
        />
      </SurfaceSwap>
    </SurfaceStage>
  );
}

export const notificationsSurface = defineSurface({
  component: NotificationsSurface,
  description: "Recent activity and alerts",
  icon: NOTIFICATIONS_ICON,
  title: NOTIFICATIONS_TITLE,
});
