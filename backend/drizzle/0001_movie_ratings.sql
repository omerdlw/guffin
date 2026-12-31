CREATE TABLE public.movie_ratings (
    tmdb_id integer NOT NULL,
    ratings jsonb,
    fetched_at timestamp with time zone,
    attempted_at timestamp with time zone DEFAULT now() NOT NULL,
    refresh_at timestamp with time zone,
    last_status smallint,
    CONSTRAINT movie_ratings_pkey PRIMARY KEY (tmdb_id),
    CONSTRAINT movie_ratings_tmdb_id_check CHECK ((tmdb_id > 0))
);
--> statement-breakpoint
CREATE INDEX idx_movie_ratings_attempted ON public.movie_ratings USING btree (attempted_at);
--> statement-breakpoint
ALTER TABLE public.movie_ratings ENABLE ROW LEVEL SECURITY;
