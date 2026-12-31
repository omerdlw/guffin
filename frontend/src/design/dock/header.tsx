import { type ReactNode, useState } from "react";
import { useSurfaceAction } from "@omerdlw/core/dock";
import { Button, Image, Progress, Segmented } from "@omerdlw/ui-sdk";
import { PANE } from "@/design/tokens/surface";
import { cn } from "@/design/tokens/recipe";
import { useDockLinkClick } from "@/design/dock/link";
import {
  SURFACE_META,
  SURFACE_TITLE,
  SurfaceSearch,
} from "@/design/dock/surface";
import { Icon } from "@/design/primitives/icon";
import { type Segment, segment } from "@/design/primitives/segment";
import { tipProps } from "@/design/primitives/tip";

const ROW = "flex w-full min-w-0 items-center gap-2 select-none";

export function SurfaceHeader({ children }: { children: ReactNode }) {
  return (
    <div className={ROW} data-surface-header="">
      {children}
    </div>
  );
}

export function SurfaceHeaderActions({ children }: { children: ReactNode }) {
  useSurfaceAction(
    <div className="flex min-w-0 flex-1 flex-wrap items-end justify-center gap-2 *:pointer-events-auto">
      {children}
    </div>,
  );
  return null;
}

export function SurfaceHeaderPane({
  children,
  className,
  fit = false,
}: {
  children: ReactNode;
  className?: string;
  fit?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center",
        fit ? "shrink-0" : "flex-1",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SurfaceHeaderStatus({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <span
      aria-live="polite"
      className={cn(
        PANE,
        "flex h-ui-md shrink-0 items-center gap-2.5 rounded-ui-md ps-3 pe-4 text-ui-md font-medium whitespace-nowrap text-ui-foreground tabular-nums select-none",
      )}
    >
      <Progress aria-hidden shape="ring" size="xs" value={value} />
      {label}
    </span>
  );
}

interface HeaderActionProps {
  disabled?: boolean;
  icon: string;
  label: string;
  loading?: boolean;
  onClick?: () => void;
  text?: boolean;
}

export const OVER_SURFACE = PANE;

const actionProps = ({
  icon,
  label,
  text = false,
}: Pick<HeaderActionProps, "icon" | "label" | "text">) => ({
  ...tipProps(text ? undefined : label, { kind: "control" }),
  "aria-label": text ? undefined : label,
  children: (
    <>
      <Icon className="center shrink-0" icon={icon} size={18} />
      {text ? <span className="truncate tabular-nums">{label}</span> : null}
    </>
  ),
  className: OVER_SURFACE,
  icon: !text,
  size: "md" as const,
});

export function SurfaceHeaderAction({
  disabled,
  icon,
  label,
  loading,
  onClick,
  text,
}: HeaderActionProps) {
  return (
    <Button
      {...actionProps({ icon, label, text })}
      disabled={disabled}
      loading={loading}
      onClick={onClick}
    />
  );
}

export function SurfaceDiscard({
  disabled,
  onClick,
}: Pick<HeaderActionProps, "disabled" | "onClick">) {
  return (
    <SurfaceHeaderAction
      disabled={disabled}
      icon="solar:close-circle-bold"
      label="Discard"
      onClick={onClick}
      text
    />
  );
}

export function SurfaceHeaderLink({
  href,
  icon,
  label,
  onNavigated,
  text,
}: Pick<HeaderActionProps, "icon" | "label" | "text"> & {
  href: string;
  onNavigated?: () => void;
}) {
  const onClick = useDockLinkClick(href, onNavigated);
  return (
    <Button
      {...actionProps({ icon, label, text })}
      href={href}
      onClick={onClick}
    />
  );
}

export function SurfaceHeaderCard({
  detail,
  media,
  title,
}: {
  detail: ReactNode;
  media: ReactNode;
  title: string;
}) {
  return (
    <div
      className={cn(
        OVER_SURFACE,
        "flex max-w-80 min-w-0 items-center gap-3 rounded-ui-md p-2 pe-5 text-left select-none",
      )}
    >
      {media}
      <span className="flex min-w-0 flex-col">
        <span className={SURFACE_TITLE}>{title}</span>
        <span className={cn(SURFACE_META, "tabular-nums")}>{detail}</span>
      </span>
    </div>
  );
}

export function SurfaceHeaderSubject({
  href,
  icon,
  posterUrl,
  title,
}: {
  href: string;
  icon: string;
  posterUrl?: string | null;
  title: string;
}) {
  const onClick = useDockLinkClick(href);
  return (
    <Button
      className={cn(OVER_SURFACE, "max-w-80 min-w-0 ps-3")}
      href={href}
      onClick={onClick}
      size="md"
    >
      {posterUrl ? (
        <span className="aspect-2/3 h-7 shrink-0 overflow-hidden rounded-ui-xs bg-ui-control">
          <Image alt="" src={posterUrl} radius="none" />
        </span>
      ) : (
        <Icon className="center shrink-0" icon={icon} size={18} />
      )}
      <span className="truncate">{title}</span>
    </Button>
  );
}

export function SurfaceTabs<K extends string>({
  items,
  label,
  onChange,
  search,
  value,
}: {
  items: readonly Segment<K>[];
  label: string;
  onChange: (key: K) => void;
  search?: {
    label: string;
    onChange: (query: string) => void;
    value: string;
  } | null;
  value: K;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isSearching = Boolean(search) && isOpen;
  const toggle = () => {
    search?.onChange("");
    setIsOpen(!isOpen);
  };
  const name = isSearching ? "Close search" : (search?.label ?? "");
  return (
    <SurfaceHeader>
      <SurfaceHeaderPane>
        {search && isSearching ? (
          <SurfaceSearch
            autoFocus
            className="w-full"
            label={search.label}
            onChange={search.onChange}
            value={search.value}
          />
        ) : (
          <Segmented
            aria-label={label}
            items={items.map(segment)}
            onChange={onChange}
            value={value}
            width="full"
          />
        )}
      </SurfaceHeaderPane>
      {search ? (
        <Button
          {...tipProps(name, { kind: "control" })}
          aria-expanded={isSearching}
          aria-label={name}
          className="shrink-0"
          icon
          onClick={toggle}
        >
          <Icon
            icon={isSearching ? "solar:close-bold" : "solar:magnifer-linear"}
            size={18}
          />
        </Button>
      ) : null}
    </SurfaceHeader>
  );
}
