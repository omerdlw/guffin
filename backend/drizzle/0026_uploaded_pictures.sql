ALTER DOMAIN public.http_url DROP CONSTRAINT http_url_check;
--> statement-breakpoint
ALTER DOMAIN public.http_url ADD CONSTRAINT http_url_check CHECK (
  char_length(VALUE) <= 2048
  AND (
    VALUE ~ '^https?://[^[:space:]]+$'
    OR VALUE ~ '^/media/(avatar|background)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|png)$'
  )
);
