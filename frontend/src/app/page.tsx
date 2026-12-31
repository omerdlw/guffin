import {
  type ComponentType,
  type JSX,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { DOCK_EVENTS } from "@omerdlw/core/dock";
import { EVENT_TYPES, globalEvents } from "@omerdlw/core/events";
import { report, toUserMessage } from "@omerdlw/core/utils";
import { Button } from "@omerdlw/ui-sdk";
import { found, isMissing, type Missing } from "@/lib/errors";
import { Head, type HeadProps } from "@/lib/head";
import { refreshPages } from "@/lib/stale";
import { ghost } from "./handoff";

export type Loaded<P> = (P & { head?: HeadProps }) | null;

function Shown<P extends object>({
  data,
  head,
  view: View,
}: {
  data: Promise<Loaded<P> | Missing>;
  head?: ReactNode;
  view: ComponentType<P>;
}): JSX.Element {
  const loaded = found(use(data));
  return (
    <>
      {loaded?.head || !head ? <Head {...loaded?.head} /> : head}
      {loaded ? <View {...loaded} /> : null}
    </>
  );
}

function KeptTitle(): JSX.Element | null {
  const [title] = useState(() =>
    typeof document === "undefined" ? null : document.title,
  );
  return title ? <title>{title}</title> : null;
}

export function Page<P extends object>({
  data,
  head,
  loading,
  view,
}: {
  data: Promise<Loaded<P> | Missing>;
  head?: ReactNode;
  loading: ReactNode;
  view: ComponentType<P>;
}): JSX.Element {
  return (
    <Suspense
      fallback={
        <>
          <KeptTitle />
          {loading}
        </>
      }
    >
      <Shown data={data} head={head} view={view} />
    </Suspense>
  );
}

export function PageLoading({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    element.dataset.hydrated = "";
    return () => {
      if (!element.isConnected) return;
      const boxes = Array.from(element.children, (child) =>
        child.getBoundingClientRect(),
      );
      const remove = ghost(element, boxes);
      requestAnimationFrame(() => {
        if (element.isConnected) remove();
      });
    };
  }, []);
  return (
    <div className="contents" data-loading="" ref={root}>
      {children}
    </div>
  );
}

function NotFound(): JSX.Element {
  useEffect(() => {
    globalEvents.emit(DOCK_EVENTS.NOT_FOUND, { path: "not-found" });
    return () =>
      globalEvents.emit(DOCK_EVENTS.NOT_FOUND, { clear: true, path: "" });
  }, []);

  return <Head robots="noindex" />;
}

export function AppError({ error }: { error: unknown }): JSX.Element {
  const missing = isMissing(error);

  useEffect(() => {
    if (missing) return;
    report("App", error);
    globalEvents.emit(EVENT_TYPES.APP_ERROR, {
      error,
      message: toUserMessage(error),
      resetError: refreshPages,
      source: "app-error-boundary",
    });
  }, [error, missing]);

  return missing ? <NotFound /> : <Head />;
}

export function pageError(name: string) {
  const title = `${name} unavailable`;

  return function PageError({ error }: { error: unknown }): JSX.Element {
    const missing = isMissing(error);

    useEffect(() => {
      if (!missing) report(title, error);
    }, [error, missing]);

    if (missing) return <NotFound />;
    return (
      <main
        id="main"
        className="flex min-h-screen flex-col items-center justify-center p-6 text-center"
      >
        <Head title={title} />
        <h2 className="text-heading text-ui-foreground">{title}</h2>
        <p className="mt-2 text-ui-md text-ui-foreground-muted">
          We couldn’t load this {name.toLowerCase()} right now. Please try again
          in a moment
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Button intent="primary" onClick={() => refreshPages()}>
            Try again
          </Button>
          <Button href="/">Home</Button>
        </div>
      </main>
    );
  };
}
