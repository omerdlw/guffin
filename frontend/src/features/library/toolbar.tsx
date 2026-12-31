import { type JSX, useEffect, useRef, useState, useTransition } from "react";
import { Input, Select } from "@omerdlw/ui-sdk";
import { useRouter } from "@/lib/router";
import {
  QUERY_PARAM,
  type ToolbarField,
} from "@guffin/shared/features/library/model";

const TYPING_MS = 300;

export const searchWidth = (single: boolean) =>
  single ? "flex-1" : "basis-full md:basis-0 md:flex-1";

export const fieldWidth = (single: boolean) =>
  single ? "w-44 shrink-0 sm:w-56" : "min-w-36 flex-1 md:w-44 md:flex-none";

export function ListsToolbar({
  base,
  fields,
  keep,
  label,
  placeholder,
  query,
}: {
  base: string;
  fields: ToolbarField[];
  keep?: Record<string, string>;
  label: string;
  placeholder: string;
  query: string;
}): JSX.Element {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const servedValues = Object.fromEntries(
    fields.map((field) => [field.key, field.value]),
  );
  const servedKey = JSON.stringify([query, servedValues]);
  const [chosen, setChosen] = useState({ query, values: servedValues });
  const [served, setServed] = useState(servedKey);
  if (served !== servedKey) {
    setServed(servedKey);
    setChosen({ query, values: servedValues });
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (next: typeof chosen) => {
    const params = new URLSearchParams(keep);
    const text = next.query.trim();
    if (text) params.set(QUERY_PARAM, text);
    for (const field of fields) {
      const value = next.values[field.key];
      if (value && value !== field.fallback) params.set(field.key, value);
    }
    const search = params.toString();
    const href = search ? `${base}?${search}` : base;
    startTransition(() => router.replace(href));
  };

  const type = (text: string) => {
    const next = { ...chosen, query: text };
    setChosen(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(next), TYPING_MS);
  };

  const pick = (key: string, value: string) => {
    if (chosen.values[key] === value) return;
    const next = { ...chosen, values: { ...chosen.values, [key]: value } };
    setChosen(next);
    clearTimeout(timer.current);
    go(next);
  };

  const single = fields.length === 1;

  return (
    <div
      className="flex flex-wrap items-center gap-3"
      data-scene-part="filters"
    >
      <Input
        aria-label={label}
        className={searchWidth(single)}
        onChange={(event) => type(event.target.value)}
        placeholder={placeholder}
        type="search"
        value={chosen.query}
        width="full"
      />
      {fields.map((field) => (
        <Select
          aria-label={field.label}
          className={fieldWidth(single)}
          key={field.key}
          onChange={(value) => pick(field.key, value)}
          items={field.options}
          value={chosen.values[field.key] ?? field.fallback}
        />
      ))}
    </div>
  );
}
