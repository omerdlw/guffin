import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, type DialogProps } from "@omerdlw/ui-sdk";
import { cn } from "@/design/tokens/recipe";

type SheetProps<T> = Omit<DialogProps, "children" | "open"> & {
  readonly item: T | null;
  readonly children: (item: T) => ReactNode;
};

export function ItemDialog<T>({ children, item, ...dialog }: SheetProps<T>) {
  const [last, setLast] = useState(item);
  if (item !== null && item !== last) setLast(item);
  if (last === null) return null;
  return createPortal(
    <Dialog {...dialog} open={item !== null}>
      {children(last)}
    </Dialog>,
    document.body,
  );
}

export function Lightbox<T>({
  className,
  label,
  look,
  ...dialog
}: SheetProps<T> & { readonly label?: string }) {
  return (
    <ItemDialog
      {...dialog}
      aria-label={label}
      className={cn(
        "w-auto max-w-none overflow-visible rounded-none bg-transparent shadow-none ring-0",
        className,
      )}
      look={{ ...look, body: "overflow-visible p-0", header: "hidden" }}
    />
  );
}
