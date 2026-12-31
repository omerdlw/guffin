import { type JSX, type ReactNode, useRef, useState } from "react";
import { report } from "@omerdlw/core/utils";
import { Progress, toast } from "@omerdlw/ui-sdk";
import { Mark } from "@/features/settings/panel";
import { type ImportRun, useLetterboxdImport } from "./hooks";
import {
  collectFilms,
  EXPORT_LISTS,
  type ExportList,
  IMPORT_MAX,
  type ImportCounts,
  type LetterboxdFile,
  letterboxdFileOf,
} from "@guffin/shared/features/letterboxd/model";
import { isZip, readZipText } from "./zip";
import { HighlightGroup, useHighlight } from "@/design/primitives/highlight";
import { Icon } from "@/design/primitives/icon";
import {
  GROUP_HIGHLIGHT,
  groupRowVariants,
  SURFACE_GROUP,
  SURFACE_META,
  SURFACE_PANEL,
  SURFACE_STACK,
  SURFACE_TEXT,
  SURFACE_TITLE,
} from "@/design/dock/surface";
import { cn, LABEL } from "@/design/tokens";

const COUNT_LABELS: Record<keyof ImportCounts, string> = {
  watched: "films marked watched",
  diary: "diary entries",
  reviews: "ratings and reviews",
  liked: "likes",
  watchlist: "films added to your watchlist",
};

const MISSING_SHOWN = 50;

async function readExport(
  files: readonly File[],
): Promise<Map<LetterboxdFile, string>> {
  const found = new Map<LetterboxdFile, string>();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isZip(bytes)) {
      const texts = await readZipText(bytes, (name) =>
        Boolean(letterboxdFileOf(name)),
      );
      for (const [name, text] of texts) {
        const kind = letterboxdFileOf(name);
        if (kind) found.set(kind, text);
      }
      continue;
    }
    const kind = letterboxdFileOf(file.name);
    if (kind) found.set(kind, new TextDecoder().decode(bytes));
  }
  return found;
}

function Row({
  children,
  description,
  end,
  icon,
  id,
  title,
}: {
  children: (row: {
    className: string;
    content: ReactNode;
    highlight: ReturnType<typeof useHighlight>["props"];
  }) => JSX.Element;
  description: string;
  end?: ReactNode;
  icon: string;
  id: string;
  title: string;
}): JSX.Element {
  const highlight = useHighlight(id, GROUP_HIGHLIGHT);
  return children({
    className: groupRowVariants({
      action: true,
      className: "h-auto justify-start pr-4",
    }),
    content: (
      <>
        {highlight.node}
        <Mark icon={icon} />
        <span className={SURFACE_TEXT}>
          <span className={SURFACE_TITLE}>{title}</span>
          <span className={cn(SURFACE_META, "font-medium")}>{description}</span>
        </span>
        {end}
      </>
    ),
    highlight: highlight.props,
  });
}

function Summary({ run }: { run: ImportRun }): JSX.Element {
  const { counts: found, done, missing } = run.progress;
  const matched = done - missing.length;
  const counts = (Object.keys(COUNT_LABELS) as (keyof ImportCounts)[]).filter(
    (key) => found[key] > 0,
  );
  return (
    <div
      className={cn(
        SURFACE_PANEL,
        "flex flex-col gap-1.5 p-4 text-ui-sm text-ui-foreground-muted",
      )}
    >
      <span className="font-semibold text-ui-foreground">
        Matched {matched} of {done} films
      </span>
      {counts.length > 0 ? (
        counts.map((key) => (
          <span key={key}>
            {found[key]} {COUNT_LABELS[key]}
          </span>
        ))
      ) : matched > 0 ? (
        <span>Everything was already here, so nothing changed</span>
      ) : null}
      {missing.length > 0 ? (
        <details className="mt-1">
          <summary className="cursor-pointer font-medium text-ui-foreground">
            {missing.length} couldn&apos;t be matched
          </summary>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-ui-foreground-muted">
            {missing.slice(0, MISSING_SHOWN).map((name) => (
              <li key={name}>{name}</li>
            ))}
            {missing.length > MISSING_SHOWN ? (
              <li>and {missing.length - MISSING_SHOWN} more</li>
            ) : null}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function importDescription(run: ImportRun | null, isReading: boolean): string {
  if (isReading) return "Reading your files";
  if (!run) return "The .zip from Letterboxd, or its CSV files";
  const { done } = run.progress;
  switch (run.status) {
    case "importing":
      return `${done} of ${run.total} films. You can leave this page`;
    case "stopped":
      return `Stopped after ${done} of ${run.total} films. Choose the same file to finish`;
    case "done":
      return "Choose another export to import again";
  }
}

function rejection(count: number | null): string | null {
  if (count === null) {
    return "Couldn't read that file. Pick the .zip Letterboxd sent you";
  }
  if (count === 0) return "No films found. Pick the .zip Letterboxd sent you";
  if (count > IMPORT_MAX) {
    return `Imports can take up to ${IMPORT_MAX} films at a time`;
  }
  return null;
}

function Group({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <p className={cn(LABEL, "px-3 text-ui-foreground-muted")}>{label}</p>
      {children}
    </div>
  );
}

export function LetterboxdPanel(): JSX.Element {
  const picker = useRef<HTMLInputElement>(null);
  const { run, start } = useLetterboxdImport();
  const [isReading, setIsReading] = useState(false);
  const isImporting = run?.status === "importing";
  const busy = isReading || isImporting;

  const read = async (files: readonly File[]) => {
    setIsReading(true);
    const films = await readExport(files).then(collectFilms, (error) => {
      report("Letterboxd read", error);
      return null;
    });
    setIsReading(false);
    const problem = rejection(films?.length ?? null);
    if (problem) toast(problem);
    else start(films!);
  };

  return (
    <div className={cn(SURFACE_STACK, "gap-4")}>
      <Group label="Import">
        <HighlightGroup className={SURFACE_GROUP}>
          <Row
            description={importDescription(run, isReading)}
            end={
              run && isImporting ? (
                <span className="center shrink-0 text-ui-foreground-muted">
                  <Progress
                    aria-hidden
                    shape="ring"
                    size="xs"
                    value={(run.progress.done / run.total) * 100}
                  />
                </span>
              ) : null
            }
            icon="solar:folder-open-bold"
            id="import"
            title={
              busy ? "Importing from Letterboxd" : "Import from Letterboxd"
            }
          >
            {({ className, content, highlight }) => (
              <button
                className={className}
                disabled={busy}
                onClick={() => picker.current?.click()}
                {...highlight}
                type="button"
              >
                {content}
              </button>
            )}
          </Row>
        </HighlightGroup>
        <input
          accept=".zip,.csv"
          className="hidden"
          multiple
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = "";
            if (files.length > 0) void read(files);
          }}
          ref={picker}
          type="file"
        />
        {run && !isImporting && run.progress.done > 0 ? (
          <Summary run={run} />
        ) : null}
      </Group>
      <Group label="Export">
        <HighlightGroup className={SURFACE_GROUP}>
          {(Object.keys(EXPORT_LISTS) as ExportList[]).map((list) => (
            <Row
              description={EXPORT_LISTS[list].description}
              end={
                <Icon
                  className="center shrink-0 text-ui-foreground-muted group-hover:text-ui-foreground"
                  icon="solar:document-text-bold"
                  size={16}
                />
              }
              icon="solar:clapperboard-play-bold"
              id={list}
              key={list}
              title={EXPORT_LISTS[list].title}
            >
              {({ className, content, highlight }) => (
                <a
                  className={className}
                  download={EXPORT_LISTS[list].file}
                  href={`/api/account/letterboxd?list=${list}`}
                  {...highlight}
                >
                  {content}
                </a>
              )}
            </Row>
          ))}
        </HighlightGroup>
        <p className={cn(SURFACE_META, "px-3 whitespace-normal")}>
          Letterboxd reads these files from its own import page.
        </p>
      </Group>
    </div>
  );
}
