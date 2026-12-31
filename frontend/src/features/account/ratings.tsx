import type { JSX } from "react";
import { cn } from "@/design/tokens";
import { DockLink } from "@/design/dock/link";
import { RatingStars } from "@/features/reviews/rating";
import type { ReviewSummary } from "@guffin/shared/features/reviews/model";
import { pluralize } from "@guffin/shared/lib/format";
import { ACCOUNT_RATINGS } from "./classes";
import { AccountPart } from "./theme";

export function AccountRatings({
  className,
  href,
  summary,
}: {
  className: string;
  href: string;
  summary: ReviewSummary;
}): JSX.Element | null {
  const { average, distribution, rated } = summary;
  if (rated === 0 || average === null) return null;
  const peak = Math.max(1, ...distribution);

  return (
    <AccountPart className={className} name="stat">
      <DockLink
        aria-label={`${pluralize(rated, "rating")}, ${average.toFixed(1)} on average`}
        className={ACCOUNT_RATINGS.link}
        href={href}
      >
        <span className={ACCOUNT_RATINGS.bars}>
          {distribution.map((total, step) => (
            <span
              className={cn(
                "flex-1 rounded-t-hair",
                total > 0 ? "bg-ui-rating" : "bg-ui-control",
              )}
              key={step}
              style={{ height: `${Math.max(6, (total / peak) * 100)}%` }}
              title={`${(step + 1) / 2} stars: ${total}`}
            />
          ))}
        </span>
        <span className={ACCOUNT_RATINGS.foot}>
          <span className="flex items-center gap-2">
            <span className="font-medium text-ui-foreground">
              {average.toFixed(1)}
            </span>
            <RatingStars rating={Math.round(average * 2) / 2} size={11} />
          </span>
          {pluralize(rated, "rating")}
        </span>
      </DockLink>
    </AccountPart>
  );
}
