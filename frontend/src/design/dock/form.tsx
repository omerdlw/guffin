import {
  type ComponentProps,
  type JSX,
  type ReactNode,
  type RefObject,
  useId,
  useRef,
} from "react";
import { Button, Textarea } from "@omerdlw/ui-sdk";
import { SurfacePart } from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { tipProps } from "@/design/primitives/tip";
import { cn } from "@/design/tokens/recipe";

export function SideButton({
  disabled,
  icon,
  iconClassName = "text-ui-primary",
  iconOn = icon,
  intent = "neutral",
  label,
  loading,
  onClick,
  pressed,
  tip = label,
}: {
  disabled?: boolean;
  icon: string;
  iconClassName?: string;
  iconOn?: string;
  intent?: "neutral" | "primary";
  label: string;
  loading?: boolean;
  onClick: () => void;
  pressed?: boolean;
  tip?: string;
}): JSX.Element {
  return (
    <Button
      {...tipProps(tip, { kind: "control" })}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        "shrink-0",
        pressed && "bg-ui-control-active text-ui-foreground",
      )}
      disabled={disabled}
      icon
      intent={intent}
      loading={loading}
      onClick={onClick}
    >
      <Icon
        className={cn(pressed && iconClassName)}
        icon={pressed ? iconOn : icon}
        size={18}
      />
    </Button>
  );
}

export function SurfaceEnds({
  children,
  end,
  fill = false,
  start,
}: {
  children: ReactNode;
  end?: ReactNode;
  fill?: boolean;
  start?: ReactNode;
}): JSX.Element {
  return (
    <SurfacePart
      className={cn(
        "grid w-full items-center",
        fill
          ? "grid-cols-[auto_minmax(0,1fr)_auto] gap-2.5"
          : "grid-cols-[1fr_auto_1fr]",
      )}
      name="item"
    >
      <span className="flex justify-start">{start}</span>
      {children}
      <span className="flex justify-end">{end}</span>
    </SurfacePart>
  );
}

export function TextBox({
  children,
  counterFrom = 0,
  disabled,
  field,
  fieldRef,
  label,
  lengthOf = (text) => text.length,
  maxLength,
  maxRows = 10,
  mayExceed = false,
  onChange,
  placeholder,
  rows = 4,
  value,
}: {
  children?: ReactNode;
  counterFrom?: number;
  disabled?: boolean;
  field?: Omit<Partial<ComponentProps<typeof Textarea>>, "ref">;
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  label: string;
  lengthOf?: (text: string) => number;
  maxLength: number;
  maxRows?: number;
  mayExceed?: boolean;
  onChange: (value: string) => void;
  placeholder: string;
  rows?: number;
  value: string;
}): JSX.Element {
  const own = useRef<HTMLTextAreaElement>(null);
  const area = fieldRef ?? own;
  const countId = useId();
  const length = lengthOf(value);
  const isCounted = length >= counterFrom;
  return (
    <div className="press-field w-full rounded-ui-md bg-ui-control ring-1 ring-ui-border ring-inset hover:bg-ui-control-hover hover:ring-ui-border-strong has-[textarea:focus]:bg-ui-control-hover has-[textarea:focus]:ring-ui-border-strong">
      <Textarea
        {...field}
        aria-describedby={isCounted ? countId : undefined}
        aria-label={label}
        disabled={disabled}
        look={{
          box: "bg-transparent ring-0 data-hovered:bg-transparent data-focused:bg-transparent",
          control: "px-4.5 pt-3.5 pb-1",
        }}
        maxLength={mayExceed ? undefined : maxLength}
        maxRows={maxRows}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        ref={area}
        rows={rows}
        value={value}
        width="full"
      />
      <div
        className="flex min-h-ui-md cursor-text items-center p-2 pr-4.5"
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          area.current?.focus();
        }}
      >
        {children}
        {isCounted ? (
          <span
            className={cn(
              "pointer-events-none ms-auto text-ui-xs tabular-nums",
              length > maxLength
                ? "text-ui-danger"
                : length === maxLength
                  ? "text-ui-foreground"
                  : "text-ui-foreground-muted",
            )}
            id={countId}
          >
            {`${length} / ${maxLength}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}
