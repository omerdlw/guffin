import { type JSX, useEffect } from "react";
import {
  REVIEW_KINDS,
  REVIEWS_PAGE_SIZE,
} from "@guffin/shared/features/reviews/model";
import { accountHref } from "@guffin/shared/lib/site";
import { ReviewsFilters, ReviewsList } from "./feed";
import type { ReviewsPage } from "./load";
import { accountNote } from "@/features/account/ahead";
import { Pager } from "@/design/primitives/pager";
import { EmptyLine } from "@/design/primitives/empty-line";

export function ReviewsView({
  account,
  isOwner,
  kind,
  media,
  page,
  signedIn,
  sort,
  summary,
}: ReviewsPage): JSX.Element {
  const { rated, written } = summary;
  const { username } = account;
  useEffect(() => {
    if (rated + written === 0) return;
    const parts = [
      `${written.toLocaleString("en-US")} ${written === 1 ? "review" : "reviews"}`,
      `${rated.toLocaleString("en-US")} ${rated === 1 ? "rating" : "ratings"}`,
    ];
    accountNote.publish({ text: parts.join(" · "), username });
    return () => {
      accountNote.publish(null);
    };
  }, [rated, username, written]);

  if (summary.rated + summary.written === 0) {
    const nothing = media === "series" ? "series reviews" : "reviews";
    return (
      <section className="flex flex-col gap-8" data-section="reviews">
        <EmptyLine>
          {isOwner
            ? `Rate or review a ${media === "series" ? "series" : "film"} from its page and it shows up here`
            : `No ${nothing} yet`}
        </EmptyLine>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-8" data-section="reviews">
      <ReviewsFilters
        base={`${accountHref(account.username)}/reviews`}
        keep={media === "series" ? { media } : undefined}
        kind={kind}
        sort={sort}
      />
      {page.items.length > 0 ? (
        <ReviewsList
          isOwner={isOwner}
          key={media}
          kind={kind}
          media={media}
          page={page}
          signedIn={signedIn}
          username={account.username}
        />
      ) : (
        <div>
          <EmptyLine>No {REVIEW_KINDS[kind].toLowerCase()} yet</EmptyLine>
          <Pager size={REVIEWS_PAGE_SIZE} total={page.total} />
        </div>
      )}
    </section>
  );
}
