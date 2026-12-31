import type { JSX } from "react";
import { usePage } from "@omerdlw/core/kernel";
import {
  CHOSEN,
  cn,
  CONTAINER_CLASS,
  CONTROL,
  HEADLINE_CLASS,
  LABEL,
  PAGE_CLASS,
  PROSE_CLASS,
} from "@/design/tokens";
import {
  LEGAL_CONTACT_EMAIL,
  type LegalBlock,
  type LegalDocument,
} from "./documents";
import { LEGAL } from "./theme";
import { DockClear } from "@/design/dock/control";
import { DockLink } from "@/design/dock/link";
import { ExternalLink, Link } from "@/design/primitives/link";

const LEGAL_LAST_UPDATED = "December 30, 2026";

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
] as const;

const LEGAL_PILL_BASE_CLASS =
  "inline-flex h-ui-md items-center rounded-ui-md px-4 text-ui-md font-medium outline-none";

const LEGAL_TOKEN_PATTERN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;

const LEGAL_LINK_PATTERN = /^\[([^\]]+)\]\(([^)]+)\)$/;

const sectionId = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const sectionNumber = (index: number) => String(index + 1).padStart(2, "0");

const LegalStage = LEGAL.StageRoot;
const LegalPart = LEGAL.Part;
const LegalSection = LEGAL.Section;
const LegalHeadline = LEGAL.Text;

function LegalLink({
  active,
  href,
  label,
}: {
  active: boolean;
  href: string;
  label: string;
}): JSX.Element {
  return (
    <DockLink
      aria-current={active ? "page" : undefined}
      className={cn(LEGAL_PILL_BASE_CLASS, active ? CHOSEN : CONTROL)}
      href={href}
    >
      {label}
    </DockLink>
  );
}

function LegalLinks({ active }: { active: string | null }): JSX.Element {
  return (
    <nav aria-label="Legal" className="flex flex-wrap gap-2">
      {LEGAL_LINKS.map((link) => (
        <LegalLink
          active={active === link.href}
          href={link.href}
          key={link.href}
          label={link.label}
        />
      ))}
      <ExternalLink
        className={cn(LEGAL_PILL_BASE_CLASS, CONTROL)}
        href={`mailto:${LEGAL_CONTACT_EMAIL}`}
        target="_self"
      >
        Contact
      </ExternalLink>
    </nav>
  );
}

function LegalToken({ token }: { token: string }): JSX.Element {
  if (token.startsWith("**") && token.endsWith("**")) {
    return (
      <strong className="font-semibold text-ui-foreground">
        {token.slice(2, -2)}
      </strong>
    );
  }

  const link = LEGAL_LINK_PATTERN.exec(token);
  if (!link) return <>{token}</>;

  const [, label, href] = link;
  return href.startsWith("/") ? (
    <DockLink href={href} variant="inline">
      {label}
    </DockLink>
  ) : (
    <ExternalLink href={href} variant="inline">
      {label}
    </ExternalLink>
  );
}

function LegalText({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split(LEGAL_TOKEN_PATTERN).map((token, index) => (
        <LegalToken key={index} token={token} />
      ))}
    </>
  );
}

function LegalBlockView({
  block,
  index,
}: {
  block: LegalBlock;
  index: number;
}): JSX.Element {
  if (block.kind === "paragraph") {
    return (
      <LegalPart as="p" index={index} name="prose">
        <LegalText text={block.text} />
      </LegalPart>
    );
  }
  return (
    <LegalPart
      as="ul"
      className="flex list-disc flex-col gap-2 pl-5"
      index={index}
      name="prose"
    >
      {block.items.map((item) => (
        <li key={item}>
          <LegalText text={item} />
        </li>
      ))}
    </LegalPart>
  );
}

function LegalIndex({ document }: { document: LegalDocument }): JSX.Element {
  return (
    <nav aria-label="On this page" className="flex flex-col gap-4">
      <p className={`${LABEL} text-ui-foreground-muted`}>On this page</p>
      <ol className="flex flex-col gap-2.5">
        {document.sections.map((section, index) => (
          <li className="flex gap-3 text-ui-md" key={section.title}>
            <span className="w-5 shrink-0 text-ui-foreground-muted tabular-nums">
              {sectionNumber(index)}
            </span>
            <Link href={`#${sectionId(section.title)}`} variant="quiet">
              {section.title}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function LegalPage({
  document,
}: {
  document: LegalDocument;
}): JSX.Element {
  usePage({
    dock: {
      description: document.description,
      icon: document.icon,
      name: document.path.slice(1),
      title: document.title,
    },
  });

  return (
    <LegalStage light={null}>
      <main className={`${PAGE_CLASS}`}>
        <DockClear extra="2rem" />
        <div className={`${CONTAINER_CLASS} pt-24 sm:pt-28 lg:pt-32`}>
          <header className="flex flex-col">
            <LegalPart
              name="eyebrow"
              as="p"
              className={`${LABEL} text-ui-foreground-muted`}
            >
              Legal · Updated {LEGAL_LAST_UPDATED}
            </LegalPart>
            <div className="mt-8 sm:mt-10">
              <LegalHeadline
                part="title"
                text={document.title}
                as="h1"
                className={HEADLINE_CLASS}
              />
            </div>
            <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <LegalPart
                name="intro"
                as="p"
                className={cn(
                  PROSE_CLASS,
                  "max-w-measure text-ui-foreground-muted",
                )}
              >
                {document.intro}
              </LegalPart>
              <LegalPart name="links">
                <LegalLinks active={document.path} />
              </LegalPart>
            </div>
          </header>

          <LegalPart
            className="mt-14 h-(--hairline) w-full bg-ui-border sm:mt-20"
            name="rule"
          />

          <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]">
            <LegalPart as="aside" className="lg:sticky lg:top-14" name="index">
              <LegalIndex document={document} />
            </LegalPart>

            <article className={`flex flex-col divide-y divide-ui-border`}>
              {document.sections.map((section, index) => (
                <section
                  className="scroll-mt-24 py-10 first:pt-0 last:pb-0"
                  id={sectionId(section.title)}
                  key={section.title}
                >
                  <LegalSection
                    as="div"
                    cue="block"
                    className="flex flex-col gap-4"
                  >
                    <LegalPart
                      name="heading"
                      as="h2"
                      className="flex items-baseline gap-4 text-heading text-ui-foreground"
                    >
                      <span
                        className={`${LABEL} text-ui-foreground-muted tabular-nums`}
                      >
                        {sectionNumber(index)}
                      </span>
                      {section.title}
                    </LegalPart>
                    <div
                      className={cn(
                        PROSE_CLASS,
                        "flex flex-col gap-4 text-ui-foreground-muted",
                      )}
                    >
                      {section.blocks.map((block, blockIndex) => (
                        <LegalBlockView
                          block={block}
                          index={blockIndex}
                          key={blockIndex}
                        />
                      ))}
                    </div>
                  </LegalSection>
                </section>
              ))}
            </article>
          </div>
        </div>
      </main>
    </LegalStage>
  );
}
