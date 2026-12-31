import type { JSX } from "react";
import { type AmbientPalette, useAmbientTheme } from "@omerdlw/core/ambient";
import { useNavigationPayload } from "@omerdlw/core/navigation";
import { useDockActions } from "@omerdlw/core/dock";
import { cn, FILM_CONTAINER_CLASS, headlineClass } from "@/design/tokens";
import { Backdrop } from "@/design/primitives/backdrop";
import { useSurfacePreload } from "@omerdlw/core/dock";
import { Button } from "@omerdlw/ui-sdk";
import { Icon } from "@/design/primitives/icon";
import { accountHref } from "@guffin/shared/lib/site";
import { AccountAvatarImage } from "./avatar";
import { followsSurface } from "@/features/surfaces/handles";
import { useHeldPalette } from "@/lib/held-palette";
import { ExternalLink } from "@/design/primitives/link";
import { usePathname, useSearchParams } from "@/lib/router";
import type { ReviewSummary } from "@guffin/shared/features/reviews/model";
import { AccountRatings } from "./ratings";
import { AccountBio } from "./bio";
import { ACCOUNT_HERO, ACCOUNT_RATINGS } from "./classes";
import {
  type ProfileLink,
  profileLink,
} from "@guffin/shared/features/account/links";
import {
  formatCount,
  joinedLabel,
  accountCover,
  profileSwatch,
  type PublicAccount,
} from "@guffin/shared/features/account/model";
import { useAccount } from "./provider";
import type { AccountCounts } from "./queries";
import { AccountPart, AccountText } from "./theme";
import { NEUTRAL } from "@/motion/choreography/stage";
import { tipProps } from "@/design/primitives/tip";

const NAME_LIMITS = [10, 16, 24] as const;

const LINK_REL = "nofollow ugc noopener noreferrer";

function EditProfile({ username }: { username: string }): JSX.Element {
  const { navigate } = useDockActions();
  return (
    <Button
      {...tipProps("Edit profile", { kind: "control" })}
      aria-label="Edit profile"
      icon
      intent="ghost"
      onClick={() => void navigate(`${accountHref(username)}/edit`)}
      size="sm"
    >
      <Icon icon="solar:pen-bold" size={14} />
    </Button>
  );
}

function People({
  account,
  counts,
}: {
  account: PublicAccount;
  counts: AccountCounts;
}): JSX.Element {
  const { openSurface } = useDockActions();
  const { account: own } = useAccount();
  useSurfacePreload(followsSurface);

  const open = (tab: "followers" | "following") =>
    void followsSurface.open(openSurface, {
      data: {
        canManageRequests: own?.id === account.id,
        displayName: account.displayName || account.username,
        tab,
        userId: account.id,
        username: account.username,
      },
    });

  const people = [
    { label: "Following", tab: "following", value: counts.following },
    { label: "Followers", tab: "followers", value: counts.followers },
  ] as const;

  return (
    <>
      {people.map(({ label, tab, value }) => (
        <li key={tab}>
          <button
            className={ACCOUNT_HERO.person}
            onClick={() => open(tab)}
            type="button"
          >
            <span className={ACCOUNT_HERO.personCount}>
              {formatCount(value)}
            </span>{" "}
            {label}
          </button>
        </li>
      ))}
    </>
  );
}

function Facts({
  account,
  counts,
  name,
}: {
  account: PublicAccount;
  counts: AccountCounts | null;
  name: string;
}): JSX.Element {
  const links = account.links
    .map(profileLink)
    .filter((link): link is ProfileLink => link !== null);
  const sites = links.filter((link) => link.site);
  const pages = links.filter((link) => !link.site);
  const joined = joinedLabel(account.createdAt);

  return (
    <AccountPart name="line">
      <ul aria-label="About" className={ACCOUNT_HERO.meta}>
        {counts ? <People account={account} counts={counts} /> : null}
        {joined ? (
          <li className={ACCOUNT_HERO.fact}>
            <Icon icon="solar:calendar-bold" size={14} />
            {joined}
          </li>
        ) : null}
        {account.location ? (
          <li className={ACCOUNT_HERO.fact}>
            <Icon aria-label="Location" icon="solar:map-point-bold" size={14} />
            <span className="truncate">{account.location}</span>
          </li>
        ) : null}
        {pages.map((link) => (
          <li className="min-w-0" key={link.url}>
            <ExternalLink
              className={cn(
                ACCOUNT_HERO.fact,
                "max-w-full text-ui-foreground-muted hover:text-ui-foreground",
              )}
              href={link.url}
              rel={LINK_REL}
            >
              <Icon icon={link.icon} size={14} />
              <span className="truncate">{link.label}</span>
            </ExternalLink>
          </li>
        ))}
        {sites.length > 0 ? (
          <li>
            <ul
              aria-label={`${name} elsewhere`}
              className="flex items-center gap-1"
            >
              {sites.map((link) => (
                <li key={link.url}>
                  <ExternalLink
                    {...tipProps(link.label, { kind: "control" })}
                    aria-label={`${name} on ${link.label}`}
                    className={ACCOUNT_HERO.social}
                    href={link.url}
                    rel={LINK_REL}
                  >
                    <Icon icon={link.icon} size={14} />
                  </ExternalLink>
                </li>
              ))}
            </ul>
          </li>
        ) : null}
      </ul>
    </AccountPart>
  );
}

export function AccountHero({
  account,
  counts,
  isOwner,
  palette,
  ratings,
}: {
  account: PublicAccount;
  counts: AccountCounts | null;
  isOwner: boolean;
  palette: AmbientPalette | null;
  ratings: Record<"movie" | "series", ReviewSummary> | null;
}): JSX.Element {
  const name = account.displayName || account.username;
  const bio = account.bio?.trim();
  const shelf = usePathname().split("/")[3];
  const media =
    useSearchParams().get("media") === "series" || shelf === "series"
      ? "series"
      : "movie";
  const cover = accountCover(account, counts !== null);
  const swatch = profileSwatch(cover);
  const held = useHeldPalette(swatch, palette);
  const { palette: lit } = useAmbientTheme(
    swatch
      ? {
          image: swatch,
          initialPalette: held,
        }
      : NEUTRAL,
  );
  useNavigationPayload("palette", lit);

  return (
    <div className={FILM_CONTAINER_CLASS}>
      {cover ? <Backdrop key={cover} size="wide" src={cover} /> : null}
      <div className={cover ? ACCOUNT_HERO.covered : ACCOUNT_HERO.bare}>
        <header className={ACCOUNT_HERO.head} data-hero="">
          <div className={ACCOUNT_HERO.identity}>
            <div className={ACCOUNT_HERO.top}>
              <AccountPart className={ACCOUNT_HERO.avatar} name="avatar">
                <AccountAvatarImage account={account} alt={name} />
              </AccountPart>
              <div className={ACCOUNT_HERO.nameRow}>
                <AccountText
                  as="h1"
                  className={cn(
                    headlineClass(name, NAME_LIMITS),
                    "text-ui-foreground",
                  )}
                  part="name"
                  text={name}
                />
                {isOwner ? <EditProfile username={account.username} /> : null}
              </div>
            </div>
            <div className={ACCOUNT_HERO.about}>
              {bio ? (
                <AccountPart className={ACCOUNT_HERO.bio} name="bio">
                  <AccountBio
                    bio={bio}
                    displayName={name}
                    username={account.username}
                  />
                </AccountPart>
              ) : null}
              <Facts account={account} counts={counts} name={name} />
            </div>
          </div>
          {ratings ? (
            <AccountRatings
              className={ACCOUNT_RATINGS.hero}
              href={`${accountHref(account.username)}/reviews?${media === "series" ? "media=series&" : ""}kind=ratings`}
              summary={ratings[media]}
            />
          ) : null}
        </header>
      </div>
    </div>
  );
}
