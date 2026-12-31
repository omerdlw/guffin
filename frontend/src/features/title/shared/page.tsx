import { type ComponentProps, type JSX, type ReactNode, Suspense } from "react";
import {
  CHAPTERS_GAP,
  cn,
  MAIN_COLUMN_CLASS,
  MOVIE_HERO,
} from "@/design/tokens";
import { type Fact, titleClass } from "@/features/detail/page.model";
import { DetailBloom, DetailPart, DetailText } from "@/features/detail/theme";
import { SocialProof } from "@/features/follows/social-proof";
import { PopularLists } from "@/features/lists/popular";
import { ReplyPanelHost } from "@/features/reviews/replies/panel";
import { compact } from "@guffin/shared/lib/array";
import { DetailGalleryWall } from "./gallery";
import {
  DetailHeroFacts,
  DetailLayout,
  DetailLogo,
  DetailReviewsLayout,
} from "./layout";
import { DetailLead } from "./lead";
import { DetailPeople } from "./people";
import { DetailRatings } from "./ratings";
import {
  type ReviewBoard,
  ReviewDigest,
  ReviewsBoard,
  ReviewsHeader,
} from "./reviews";
import { DetailScreen } from "./screen";
import { AwardsAction, ReviewsAction } from "./views";

type Media = "movie" | "series";

type Logo = ComponentProps<typeof DetailLogo>["logo"] | null;

type Ratings = ComponentProps<typeof DetailRatings>;

/** The top of a title's page: its name, what it is, what is thought of it. */
export function TitleHeader({
  actions: Actions,
  awards,
  certificate,
  children,
  facts,
  frame = (masthead) => masthead,
  genres,
  guffin,
  id,
  kicker = null,
  lead,
  logo,
  mastheadClass,
  media,
  moreActions = null,
  outside,
  tagline,
  title,
  tmdb,
}: {
  /** The bar of the viewer's own actions, which the rest stand in. */
  actions: (props: { children: ReactNode }) => ReactNode;
  awards: ComponentProps<typeof AwardsAction>["awards"];
  certificate: ComponentProps<typeof DetailHeroFacts>["certificate"];
  /** What follows the lead, under the header. */
  children?: ReactNode;
  facts: readonly (string | null)[];
  /** What the name stands in, where something is beside it. */
  frame?: (masthead: JSX.Element) => JSX.Element;
  genres: readonly { name: string }[];
  guffin: Ratings["guffin"];
  id: number;
  kicker?: string | null;
  lead: ComponentProps<typeof DetailLead> & { facts: Fact[] };
  logo: Logo;
  mastheadClass?: string | false;
  media: Media;
  moreActions?: ReactNode;
  outside: Ratings["outside"] | null;
  tagline: string | null;
  title: string;
  tmdb: Ratings["tmdb"];
}): JSX.Element {
  const shownFacts = compact<string>([...facts]);
  const genreList = genres.map((genre) => genre.name).join(", ");

  return (
    <>
      <div className={MOVIE_HERO.head} data-hero="">
        <div className={MOVIE_HERO.marquee}>
          {kicker ? (
            <DetailPart as="p" className={MOVIE_HERO.kicker} name="kicker">
              {kicker}
            </DetailPart>
          ) : null}
          {frame(
            <DetailPart
              className={cn(MOVIE_HERO.masthead, mastheadClass)}
              name="masthead"
            >
              <DetailBloom
                as="h1"
                className={cn(titleClass(title), logo && "sr-only")}
                part="title"
                text={title}
              />
              {logo ? <DetailLogo logo={logo} title={title} /> : null}
            </DetailPart>,
          )}
          {tagline ? (
            <DetailText
              as="p"
              className={MOVIE_HERO.tagline}
              part="tagline"
              text={tagline}
            />
          ) : null}
        </div>
        {shownFacts.length > 0 || certificate || genreList ? (
          <DetailHeroFacts
            certificate={certificate}
            facts={shownFacts}
            genres={genreList}
          />
        ) : null}
        {outside ? (
          <DetailRatings guffin={guffin} outside={outside} tmdb={tmdb} />
        ) : null}
        <Actions>
          <Suspense fallback={null}>
            <AwardsAction awards={awards} pageKey={`${media}:${id}`} />
          </Suspense>
          <ReviewsAction id={id} media={media} />
          {moreActions}
        </Actions>
        <div className={MOVIE_HERO.proof}>
          <SocialProof id={id} media={media} title={title} />
        </div>
      </div>
      <DetailLead {...lead} />
      {children}
    </>
  );
}

/** A film's or a series' page: the people, the pictures, then what is said. */
export function TitlePage({
  back,
  backdrop,
  board,
  gallery,
  header,
  heroPath,
  id,
  intermission,
  media,
  next,
  people,
  popularLists,
  title,
  videos,
}: {
  back?: string;
  backdrop: ReactNode;
  board: ReviewBoard;
  gallery: Pick<ComponentProps<typeof DetailScreen>, "backdrops" | "posters">;
  header: ReactNode;
  heroPath: string | null;
  id: number;
  intermission: ReactNode;
  media: Media;
  next: ReactNode;
  people: ComponentProps<typeof DetailPeople>;
  popularLists: ComponentProps<typeof PopularLists>["lists"];
  title: string;
  videos: ComponentProps<typeof DetailScreen>["videos"];
}): JSX.Element {
  return (
    <DetailLayout
      after={
        <>
          <ReviewDigest board={board} id={id} title={title} />
          <ReplyPanelHost id={id} media={media} />
          <Suspense fallback={null}>
            <PopularLists lists={popularLists} />
          </Suspense>
          <Suspense fallback={null}>{next}</Suspense>
        </>
      }
      backdrop={backdrop}
      className="movie-page"
      header={header}
      hero
      intermission={intermission}
      main={
        <div className={cn(MAIN_COLUMN_CLASS, CHAPTERS_GAP)}>
          <DetailPeople {...people} />
          <DetailScreen
            backdrops={gallery.backdrops}
            hero={heroPath}
            posters={gallery.posters}
            title={title}
            videos={videos}
          />
        </div>
      }
      tall
      wall={
        <DetailGalleryWall
          back={back}
          backdrops={gallery.backdrops}
          posters={gallery.posters}
          title={title}
        />
      }
    />
  );
}

/** All the reviews of one title, under the same picture as its page. */
export function TitleReviews({
  backdrop,
  board,
  href,
  id,
  intermission,
  logo,
  media,
  sort,
  title,
}: {
  backdrop: ReactNode;
  board: ReviewBoard;
  href: string;
  id: number;
  intermission: ReactNode;
  logo: Logo;
  media: Media;
  sort: ComponentProps<typeof ReviewsBoard>["initialSort"];
  title: string;
}): JSX.Element {
  return (
    <DetailReviewsLayout
      backdrop={backdrop}
      className="movie-page"
      header={
        <ReviewsHeader
          href={href}
          logo={logo ? <DetailLogo logo={logo} title={title} /> : null}
          title={title}
        />
      }
      intermission={intermission}
      main={
        <>
          <ReviewsBoard
            board={board}
            id={id}
            initialSort={sort}
            title={title}
          />
          <ReplyPanelHost id={id} media={media} />
        </>
      }
    />
  );
}
