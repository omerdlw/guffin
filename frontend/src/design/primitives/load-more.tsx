import { type ReactNode, useEffect, useRef } from "react";

export function LoadMoreSentinel({
  children,
  onVisible,
}: {
  children?: ReactNode;
  onVisible: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onVisible();
      },
      { rootMargin: "120px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <div aria-hidden="true" className="flex min-h-px w-full flex-col" ref={ref}>
      {children}
    </div>
  );
}
