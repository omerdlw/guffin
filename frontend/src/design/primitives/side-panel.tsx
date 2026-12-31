import {
  type JSX,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { Z_INDEX } from "@/design/tokens";
import { afterPaint, usePresence } from "@/motion";

let shown = 0;
let closeShown: (() => void) | null = null;

async function panelsStill(): Promise<void> {
  for (;;) {
    const moving = [...document.querySelectorAll(".split-pane")].flatMap(
      (pane) => pane.getAnimations(),
    );
    if (moving.length === 0) return;
    await Promise.allSettled(moving.map((animation) => animation.finished));
  }
}

function onceStill(task: () => void): () => void {
  let active = true;
  const cancel = afterPaint(() => {
    void panelsStill().then(() => {
      if (active) task();
    });
  });
  return () => {
    active = false;
    cancel();
  };
}

function likenessOf(pane: HTMLElement): HTMLElement {
  const copy = pane.cloneNode(true) as HTMLElement;
  const { insetInlineEnd } = getComputedStyle(pane);
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.style.transition = "none";
  copy.style.insetInlineEnd = insetInlineEnd;
  pane.after(copy);
  const parts = copy.querySelectorAll("*");
  pane.querySelectorAll("*").forEach((part, index) => {
    const own = parts[index];
    if (own && part.scrollTop > 0) own.scrollTop = part.scrollTop;
  });
  void getComputedStyle(copy).insetInlineEnd;
  copy.style.transition = "";
  copy.style.insetInlineEnd = "";
  return copy;
}

export function SidePanel({
  children,
  label,
  onClose,
}: {
  children: ReactNode;
  label: string;
  onClose: () => void;
}): JSX.Element {
  const [present, remove] = usePresence();
  const pane = useRef<HTMLElement>(null);
  const likeness = useRef<HTMLElement | null>(null);
  const left = useRef(false);

  useEffect(() => {
    if (!present) return;
    const root = document.documentElement;
    closeShown?.();
    closeShown = onClose;
    shown += 1;
    root.setAttribute("data-split", "");

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      if (closeShown === onClose) closeShown = null;
      shown -= 1;
      if (shown === 0) root.removeAttribute("data-split");
    };
  }, [onClose, present]);

  useEffect(() => {
    if (present) return;
    return onceStill(() => {
      left.current = true;
      remove();
    });
  }, [present, remove]);

  useLayoutEffect(() => {
    const node = pane.current;
    return () => {
      if (node && !left.current) likeness.current = likenessOf(node);
    };
  }, []);

  useEffect(
    () => () => {
      const copy = likeness.current;
      if (copy) onceStill(() => copy.remove());
    },
    [],
  );

  return createPortal(
    <aside
      aria-label={label}
      className="split-pane fixed inset-y-0 flex flex-col border-s border-ui-border bg-ui-overlay"
      inert={!present}
      ref={pane}
      style={{ zIndex: Z_INDEX.SIDE_PANEL }}
    >
      {children}
    </aside>,
    document.body,
  );
}
