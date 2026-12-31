import { useEffect } from "react";
import { landDeck } from "@/design/themes/dock.motion";

const DOCK = ".dock-root";
const UP = "data-dock-up";
const STEADY_MS = 120;
const PATIENCE_MS = 2500;
const SLIDE_MS = 900;

export function DockArrival({ ready }: { ready: boolean }): null {
  useEffect(() => {
    const root = document.documentElement;
    if (root.hasAttribute(UP)) return;
    const began = performance.now();
    let height = 0;
    let since = began;
    let frame = 0;

    const look = (now: number) => {
      const next = document.querySelector<HTMLElement>(DOCK)?.offsetHeight ?? 0;
      if (next !== height) {
        height = next;
        since = now;
      }
      const whole = ready && height > 0 && now - since >= STEADY_MS;
      if (!whole && now - began < PATIENCE_MS) {
        frame = requestAnimationFrame(look);
        return;
      }
      root.setAttribute(UP, "");
      setTimeout(landDeck, SLIDE_MS);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return null;
}
