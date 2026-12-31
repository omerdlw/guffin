import {
  type JSX,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
} from "react";
import {
  useIsSurfaceResident,
  useSurfaceAnnounce,
  useSurfaceResident,
  useSurfaceState,
} from "@omerdlw/core/dock";
import { Image } from "@omerdlw/ui-sdk";
import { usePathname } from "@/lib/router";
import {
  SurfaceHeaderActions,
  SurfaceHeaderSubject,
} from "@/design/dock/header";
import { Icon } from "@/design/primitives/icon";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { useAuth } from "@/features/auth/provider";

const KEPT_MS = 2600;

function isSame(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function SurfaceSubject({
  children,
  href,
  icon,
  posterPath = null,
  title,
}: {
  children?: ReactNode;
  href: string;
  icon: string;
  posterPath?: string | null;
  title: string;
}): JSX.Element | null {
  const pathname = usePathname();
  const isAway = !`${pathname}/`.startsWith(`${href}/`);
  if (!isAway && !children) return null;
  return (
    <SurfaceHeaderActions>
      {isAway ? (
        <SurfaceHeaderSubject
          href={href}
          icon={icon}
          posterUrl={tmdbImageUrl("poster", posterPath, "w92")}
          title={title}
        />
      ) : null}
      {children}
    </SurfaceHeaderActions>
  );
}

function EdgeFace({
  icon,
  posterPath = null,
  children,
}: {
  children: ReactNode;
  icon: string;
  posterPath?: string | null;
}): JSX.Element {
  const poster = tmdbImageUrl("poster", posterPath, "w92");
  return (
    <span className="flex items-center gap-2.5">
      {poster ? (
        <span className="aspect-2/3 h-8 shrink-0 overflow-hidden rounded-ui-xs lg:h-12">
          <Image alt="" src={poster} radius="none" />
        </span>
      ) : (
        <Icon className="text-ui-foreground-muted" icon={icon} size={20} />
      )}
      {children}
    </span>
  );
}

function DraftFace({
  icon,
  posterPath,
  title,
}: {
  icon: string;
  posterPath: string | null;
  title: string;
}): JSX.Element {
  return (
    <EdgeFace icon={icon} posterPath={posterPath}>
      <span className="flex min-w-0 flex-col items-start max-lg:hidden">
        <span className="max-w-32 truncate">{title}</span>
        <span className="text-ui-xs font-medium text-ui-foreground-muted">
          Draft
        </span>
      </span>
    </EdgeFace>
  );
}

function useSurfaceOwner(close: () => void): void {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const [owner] = useSurfaceState("owner", userId);
  const isOthers = auth.isReady && !auth.error && owner !== userId;
  const leave = useEffectEvent(() => close());
  useEffect(() => {
    if (isOthers) leave();
  }, [isOthers]);
}

export function useSurfaceDraft<T>({
  close,
  icon,
  initial,
  posterPath = null,
  title,
}: {
  close: () => void;
  icon: string;
  initial: () => T;
  posterPath?: string | null;
  title: string;
}) {
  const announce = useSurfaceAnnounce();
  const isAway = useIsSurfaceResident();
  const [base, setBase] = useSurfaceState<T>("base", initial);
  const [draft, setDraft] = useSurfaceState<T>("draft", base);
  const [isTold, setIsTold] = useSurfaceState("told", false);
  const changed = !isSame(draft, base);

  useSurfaceOwner(close);
  useSurfaceResident(
    useMemo(
      () => <DraftFace icon={icon} posterPath={posterPath} title={title} />,
      [icon, posterPath, title],
    ),
    { when: changed },
  );

  const tellKept = useEffectEvent(() => {
    if (isTold) return;
    setIsTold(true);
    announce("Draft kept", { duration: KEPT_MS });
  });
  useEffect(() => {
    if (isAway) tellKept();
  }, [isAway]);

  const rebase = (next: T) => {
    setBase(next);
    if (!changed) setDraft(next);
  };

  return {
    changed,
    draft,
    rebase,
    setDraft,
  };
}
