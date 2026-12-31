import { globalEvents } from "@omerdlw/core/events";
import { createStore, toUserMessage } from "@omerdlw/core/utils";
import { toast } from "@omerdlw/ui-sdk";
import { SOCIAL_EVENTS } from "@/features/follows/client.model";
import type { NotificationItem } from "./model";

interface Change {
  counts: (unread: number) => number;
  failure?: string;
  save: () => Promise<void>;
  shows: (item: NotificationItem) => NotificationItem | null;
}

export const UNDO_MS = 8000;
const UNDO_TOAST = "notifications-undo";

export const changes = createStore<readonly Change[]>([]);
const saved = new WeakSet<Change>();
let held: { change: Change; timer: ReturnType<typeof setTimeout> } | null =
  null;

const announce = () => globalEvents.emit(SOCIAL_EVENTS.NOTIFICATION_CHANGE);

function put(change: Change): void {
  changes.publish((current) => [...current, change]);
  announce();
}

function takeBack(change: Change): void {
  changes.publish((current) => current.filter((one) => one !== change));
  announce();
}

async function save(change: Change): Promise<void> {
  try {
    await change.save();
    saved.add(change);
    announce();
  } catch (error) {
    takeBack(change);
    if (change.failure)
      toast(toUserMessage(error, { fallback: change.failure }));
  }
}

export function make(change: Change): Promise<void> {
  put(change);
  return save(change);
}

export function settle(): Promise<void> {
  const own = held;
  if (!own) return Promise.resolve();
  held = null;
  clearTimeout(own.timer);
  toast.dismiss(UNDO_TOAST);
  return save(own.change);
}

export function hold(change: Change, title: string): void {
  void settle();
  put(change);
  held = { change, timer: setTimeout(() => void settle(), UNDO_MS) };
  toast(title, {
    action: {
      label: "Undo",
      onClick: () => {
        if (held?.change !== change) return;
        clearTimeout(held.timer);
        held = null;
        toast.dismiss(UNDO_TOAST);
        takeBack(change);
      },
    },
    id: UNDO_TOAST,
  });
}

export const withChanges = (
  items: readonly NotificationItem[],
  made: readonly Change[],
): NotificationItem[] =>
  items.flatMap((item) => {
    let now: NotificationItem | null = item;
    for (const change of made) now = now && change.shows(now);
    return now ?? [];
  });

export const countWithChanges = (unread: number): number =>
  changes
    .getSnapshot()
    .filter((change) => !saved.has(change))
    .reduce((count, change) => Math.max(0, change.counts(count)), unread);

if (typeof window !== "undefined")
  window.addEventListener("pagehide", () => void settle());
