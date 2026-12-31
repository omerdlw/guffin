import {
  type JSX,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import { createShrinkHold } from "./shrink-hold";

const SHELL = '[data-placement="top"]';
const LAYER = "[data-dock-layer]";

function footOf(content: HTMLElement): number {
  const shell = content.closest<HTMLElement>(SHELL);
  const layer = content.closest<HTMLElement>(LAYER);
  if (!shell || !layer) return 0;
  const room = shell.clientHeight - layer.offsetTop * 2;
  return room - content.offsetHeight;
}

export function Steady({ children }: { children: ReactNode }): JSX.Element {
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef<ReturnType<typeof createShrinkHold> | null>(null);

  const keep = useEffectEvent((height: number) => {
    if (frameRef.current) frameRef.current.style.minHeight = `${height}px`;
  });

  useEffect(() => {
    const frame = frameRef.current;
    const content = contentRef.current;
    const shell = content?.closest(SHELL);
    if (!frame || !content || !shell) return;
    const hold = createShrinkHold(keep);
    holdRef.current = hold;
    const sizes = new ResizeObserver(() => {
      hold.measure(
        content.offsetHeight,
        content.querySelector('[role="option"]') === null,
      );
      frame.style.setProperty("--foot", `${footOf(content)}px`);
    });
    sizes.observe(content);
    sizes.observe(shell);
    return () => {
      sizes.disconnect();
      hold.stop();
      holdRef.current = null;
    };
  }, []);

  return (
    <div
      className="spotlight-frame w-full"
      onInput={() => holdRef.current?.wait()}
      ref={frameRef}
    >
      <div className="w-full" ref={contentRef}>
        {children}
      </div>
    </div>
  );
}
