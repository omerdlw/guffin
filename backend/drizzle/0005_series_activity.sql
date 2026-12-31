ALTER TABLE public.account_activity DROP CONSTRAINT IF EXISTS account_activity_type_check;
--> statement-breakpoint
ALTER TABLE public.account_activity ADD CONSTRAINT account_activity_type_check CHECK ((type = ANY (ARRAY[
    'WATCHED_ADDED'::text, 'WATCHLIST_ADDED'::text, 'LIKED_ADDED'::text,
    'WATCH_DIARY_LOGGED'::text, 'WATCH_DIARY_REWATCHED'::text,
    'REVIEW_PUBLISHED'::text, 'RATING_LOGGED'::text, 'REVIEW_LIKED'::text,
    'LIST_CREATED'::text, 'LIST_LIKED'::text, 'LIST_COMMENTED'::text,
    'SERIES_DIARY_LOGGED'::text, 'SERIES_DIARY_REWATCHED'::text,
    'SERIES_COMPLETED'::text, 'SERIES_LIKED_ADDED'::text,
    'SERIES_WATCHLIST_ADDED'::text, 'SERIES_REVIEW_PUBLISHED'::text,
    'SERIES_RATING_LOGGED'::text, 'SERIES_SEASON_RATED'::text
])));
