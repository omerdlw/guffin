import type { MovieLogData } from "@/features/log/movie/log.surface";
import type { ListFormData } from "@guffin/shared/features/lists/model";
import type { CommentEditorData } from "@/features/reviews/editor.surface";
import type { ReviewTarget } from "@/features/reviews/review.surface";
import type { SurfaceData } from "@/features/posts/composer/model";
import type { SafetyTarget } from "@guffin/shared/features/safety/model";
import { lazySurface } from "@omerdlw/core/dock";
import type {
  SeasonLogData,
  SeriesLogData,
} from "@/features/log/series/log.surface";

export const accountBioSurface = lazySurface(() =>
  import("@/features/account/bio.surface").then((m) => m.accountBioSurface),
);

export const notificationsSurface = lazySurface(() =>
  import("@/features/notifications/notifications.surface").then(
    (m) => m.notificationsSurface,
  ),
);

export const accountSetupSurface = lazySurface(() =>
  import("@/features/account/setup.surface").then((m) => m.accountSetupSurface),
);

export const signInSurface = lazySurface(() =>
  import("@/features/auth/sign-in.surface").then((m) => m.signInSurface),
);

export const verificationSurface = lazySurface(() =>
  import("@/features/auth/verification.surface").then(
    (m) => m.verificationSurface,
  ),
);

export const movieLogSurface = lazySurface<{ data: MovieLogData }>(
  () =>
    import("@/features/log/movie/log.surface").then((m) => m.movieLogSurface),
  { id: "movie-log" },
);

export const followsSurface = lazySurface(() =>
  import("@/features/follows/follows.surface").then((m) => m.followsSurface),
);

export const listFormSurface = lazySurface<{ data: ListFormData }>(
  () => import("@/features/lists/form.surface").then((m) => m.listFormSurface),
  { id: "list-form" },
);

export const listOrderSurface = lazySurface(() =>
  import("@/features/lists/order.surface").then((m) => m.listOrderSurface),
);

export const listPickerSurface = lazySurface(() =>
  import("@/features/lists/picker/surface").then((m) => m.listPickerSurface),
);

export const reviewEditorSurface = lazySurface<{ data: CommentEditorData }>(
  () =>
    import("@/features/reviews/editor.surface").then(
      (m) => m.reviewEditorSurface,
    ),
  { id: "list-comment" },
);

export const reviewSurface = lazySurface<{ target: ReviewTarget }>(() =>
  import("@/features/reviews/review.surface").then((m) => m.reviewSurface),
);

export const postSurface = lazySurface<{ data: SurfaceData }>(
  () => import("@/features/posts/composer/surface").then((m) => m.postSurface),
  { id: "post" },
);

export const safetySurface = lazySurface<{ target: SafetyTarget }>(() =>
  import("@/features/safety/safety.surface").then((m) => m.safetySurface),
);

export const spotlightSurface = lazySurface(() =>
  import("@/features/spotlight/spotlight.surface").then(
    (m) => m.spotlightSurface,
  ),
);

export const watchProvidersSurface = lazySurface(() =>
  import("@/features/title/movie/providers.surface").then(
    (m) => m.watchProvidersSurface,
  ),
);

export const seriesLogSurface = lazySurface<{ data: SeriesLogData }>(
  () =>
    import("@/features/log/series/log.surface").then((m) => m.seriesLogSurface),
  { id: "series-log" },
);

export const seasonLogSurface = lazySurface<{ data: SeasonLogData }>(() =>
  import("@/features/log/series/log.surface").then((m) => m.seasonLogSurface),
);
