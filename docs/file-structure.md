# Dosya yapısı

Projedeki 569 dosyanın haritası. `node_modules/`, `.env` dosyaları ve
diğer takip edilmeyen çıktılar dahil değildir. Katmanlar ve adlandırma kuralları için
[architecture.md](architecture.md) dosyasına bakın.

## Özet

| Klasör      | Dosya |
| :---------- | ----: |
| `frontend/` |   413 |
| `backend/`  |   129 |
| `tests/`    |     1 |
| `shared/`   |    51 |
| `deploy/`   |     9 |
| `docs/`     |     3 |
| `scripts/`  |     1 |
| `.github/`  |     1 |
| kök         |     7 |

## Ağaç

```text
Guffin/
├── .github/  # CI
│   └── workflows/
│       └── ci.yml
├── backend/  # Hono on Node, Postgres, Drizzle, Better Auth, TMDB
│   ├── drizzle/  # sıralı SQL migration'ları
│   │   ├── meta/
│   │   │   ├── 0000_snapshot.json
│   │   │   └── _journal.json
│   │   ├── 0000_baseline.sql
│   │   ├── 0001_movie_ratings.sql
│   │   ├── 0002_series_ratings.sql
│   │   ├── 0003_series_log.sql
│   │   ├── 0004_series_lists.sql
│   │   ├── 0005_series_activity.sql
│   │   ├── 0006_series_stats.sql
│   │   ├── 0007_taste_neighbors.sql
│   │   ├── 0008_home_pulse.sql
│   │   ├── 0009_home_circle.sql
│   │   ├── 0010_home_pulse_by_media.sql
│   │   ├── 0011_blocks_mutes_reports.sql
│   │   ├── 0012_letterboxd_import.sql
│   │   ├── 0013_review_replies_mentions.sql
│   │   ├── 0014_alerts_digest_diary_tags.sql
│   │   ├── 0015_profile_location_links.sql
│   │   ├── 0016_series_favorites.sql
│   │   ├── 0017_series_review_likes.sql
│   │   ├── 0018_review_replies_repair.sql
│   │   ├── 0019_review_reply_links.sql
│   │   ├── 0020_create_titled_list.sql
│   │   ├── 0021_quick_saves.sql
│   │   ├── 0022_series_stats_in_one_pass.sql
│   │   ├── 0023_series_review_replies.sql
│   │   ├── 0024_series_feed_search_proof.sql
│   │   ├── 0025_series_review_like_counts.sql
│   │   ├── 0028_posts.sql
│   │   └── 0029_moderation.sql
│   ├── sim/  # sahte topluluk verisi yükleyici
│   │   ├── catalog.films.mjs
│   │   ├── catalog.mjs
│   │   ├── catalog.series.mjs
│   │   ├── db.mjs
│   │   ├── fixture.mjs
│   │   ├── library.mjs
│   │   ├── lists.mjs
│   │   ├── names.mjs
│   │   ├── people.mjs
│   │   ├── pictures.mjs
│   │   ├── posts.mjs
│   │   ├── posts.text.mjs
│   │   ├── random.mjs
│   │   ├── run.mjs
│   │   ├── series.mjs
│   │   ├── simulate.mjs
│   │   ├── sink.mjs
│   │   ├── social.mjs
│   │   ├── taste.mjs
│   │   ├── text.mjs
│   │   ├── time.mjs
│   │   ├── tmdb.mjs
│   │   ├── verify.mjs
│   │   └── world.mjs
│   ├── src/  # giriş noktaları, env, zamanlanmış işler
│   │   ├── features/  # feature başına tek dosya
│   │   │   ├── account.ts
│   │   │   ├── auth.ts
│   │   │   ├── company.ts
│   │   │   ├── diary.ts
│   │   │   ├── feed.extras.ts
│   │   │   ├── follows.ts
│   │   │   ├── hold.ts
│   │   │   ├── home.ts
│   │   │   ├── letterboxd.ts
│   │   │   ├── library.ts
│   │   │   ├── lists.ts
│   │   │   ├── log.ts
│   │   │   ├── moderation.ts
│   │   │   ├── movie.ts
│   │   │   ├── notifications.ts
│   │   │   ├── overview.ts
│   │   │   ├── person.ts
│   │   │   ├── posts.media.ts
│   │   │   ├── posts.rank.ts
│   │   │   ├── posts.taste.ts
│   │   │   ├── posts.ts
│   │   │   ├── reviews.ts
│   │   │   ├── safety.ts
│   │   │   ├── search.spelling.ts
│   │   │   ├── search.ts
│   │   │   ├── series.ts
│   │   │   └── spotlight.ts
│   │   ├── lib/  # veritabanı, auth, TMDB, e-posta, upload, istek altyapısı
│   │   │   ├── action.ts
│   │   │   ├── auth.ts
│   │   │   ├── cache.ts
│   │   │   ├── db.ts
│   │   │   ├── email.ts
│   │   │   ├── mdblist.ts
│   │   │   ├── public.fetch.ts
│   │   │   ├── reports.ts
│   │   │   ├── request.ts
│   │   │   ├── route.ts
│   │   │   ├── schema.ts
│   │   │   ├── security.ts
│   │   │   ├── sitemap.ts
│   │   │   ├── sql.ts
│   │   │   ├── storage.ts
│   │   │   ├── tmdb.artwork.ts
│   │   │   ├── tmdb.awards.ts
│   │   │   ├── tmdb.length.ts
│   │   │   ├── tmdb.transport.ts
│   │   │   └── tmdb.ts
│   │   ├── app.ts
│   │   ├── cron.ts
│   │   ├── env.ts
│   │   └── main.ts
│   ├── .env.example
│   ├── build.mjs
│   ├── drizzle.config.ts
│   ├── eslint.config.mjs
│   ├── package.json
│   └── tsconfig.json
├── deploy/  # sunucu için Caddy, systemd, Postgres, yedekleme
│   ├── postgres/
│   │   └── guffin.conf
│   ├── systemd/
│   │   ├── guffin-backend.service
│   │   ├── guffin-backup.service
│   │   ├── guffin-backup.timer
│   │   └── guffin-frontend.service
│   ├── backup.sh
│   ├── Caddyfile
│   ├── deploy.sh
│   └── tmpfiles.conf
├── docs/  # mimari ve deploy dokümanları
│   ├── architecture.md
│   ├── deploy.md
│   └── file-structure.md
├── frontend/  # Vite, React Router, React 19, Tailwind CSS 4
│   ├── docs/  # tasarım sistemi
│   │   └── design.md
│   ├── public/  # statik dosyalar
│   │   ├── brands/
│   │   │   ├── imdb.svg
│   │   │   ├── letterboxd.svg
│   │   │   ├── metacritic.svg
│   │   │   ├── tmdb.svg
│   │   │   ├── tomatoes-certified.svg
│   │   │   ├── tomatoes-fresh.svg
│   │   │   ├── tomatoes-rotten.svg
│   │   │   └── trakt.svg
│   │   ├── icons/
│   │   │   ├── icon-192.png
│   │   │   ├── icon-512.png
│   │   │   └── maskable-512.png
│   │   ├── apple-icon.png
│   │   ├── favicon.ico
│   │   ├── icon.svg
│   │   └── icons.json
│   ├── scripts/  # kontrol ve üretim script'leri
│   │   ├── checks/
│   │   │   └── layers.mjs
│   │   └── generate/
│   │       ├── compress.mjs
│   │       └── icons.mjs
│   ├── src/  # main.ts production sunucusudur
│   │   ├── app/  # doküman, adresler, provider'lar
│   │   │   ├── routes/  # her adres için bir dosya
│   │   │   │   ├── account/
│   │   │   │   │   ├── activity.tsx
│   │   │   │   │   ├── diary.tsx
│   │   │   │   │   ├── edit.tsx
│   │   │   │   │   ├── entry.tsx
│   │   │   │   │   ├── layout.tsx
│   │   │   │   │   ├── likes.tsx
│   │   │   │   │   ├── list.tsx
│   │   │   │   │   ├── lists.tsx
│   │   │   │   │   ├── movies.tsx
│   │   │   │   │   ├── overview.tsx
│   │   │   │   │   ├── posts.tsx
│   │   │   │   │   ├── reviews.tsx
│   │   │   │   │   ├── series.tsx
│   │   │   │   │   ├── watched.ts
│   │   │   │   │   └── watchlist.tsx
│   │   │   │   ├── files/
│   │   │   │   │   ├── manifest.ts
│   │   │   │   │   ├── movie-image.ts
│   │   │   │   │   ├── robots.ts
│   │   │   │   │   ├── series-image.ts
│   │   │   │   │   └── sitemap.ts
│   │   │   │   ├── company.tsx
│   │   │   │   ├── discover.tsx
│   │   │   │   ├── home.tsx
│   │   │   │   ├── moderation.tsx
│   │   │   │   ├── movie.reviews.tsx
│   │   │   │   ├── movie.tsx
│   │   │   │   ├── network.tsx
│   │   │   │   ├── person.tsx
│   │   │   │   ├── post.tsx
│   │   │   │   ├── privacy.tsx
│   │   │   │   ├── series.reviews.tsx
│   │   │   │   ├── series.season.tsx
│   │   │   │   ├── series.tsx
│   │   │   │   └── terms.tsx
│   │   │   ├── account-page.tsx
│   │   │   ├── detail-page.tsx
│   │   │   ├── entry.client.tsx
│   │   │   ├── entry.server.tsx
│   │   │   ├── globals.css
│   │   │   ├── handoff.ts
│   │   │   ├── history.tsx
│   │   │   ├── page.tsx
│   │   │   ├── providers.tsx
│   │   │   ├── root.tsx
│   │   │   ├── routes.ts
│   │   │   └── shelf-page.tsx
│   │   ├── design/  # token, stil, tema, dock, pakette olmayan parçalar
│   │   │   ├── dock/  # dock bileşenleri ve surface tanımı
│   │   │   │   ├── action.tsx
│   │   │   │   ├── arrival.tsx
│   │   │   │   ├── confirm.tsx
│   │   │   │   ├── control.tsx
│   │   │   │   ├── define.ts
│   │   │   │   ├── header.tsx
│   │   │   │   ├── link.tsx
│   │   │   │   ├── progress-icon.tsx
│   │   │   │   └── surface.tsx
│   │   │   ├── fonts/
│   │   │   │   └── zuume-bold.woff2
│   │   │   ├── primitives/  # temel UI bileşenleri
│   │   │   │   ├── age.tsx
│   │   │   │   ├── backdrop.tsx
│   │   │   │   ├── chapter.tsx
│   │   │   │   ├── dialog.tsx
│   │   │   │   ├── empty-line.tsx
│   │   │   │   ├── highlight.tsx
│   │   │   │   ├── hold.ts
│   │   │   │   ├── icon.tsx
│   │   │   │   ├── link.tsx
│   │   │   │   ├── load-more.tsx
│   │   │   │   ├── media-card.tsx
│   │   │   │   ├── pager.tsx
│   │   │   │   ├── poster-grid.tsx
│   │   │   │   ├── poster-scrim.tsx
│   │   │   │   ├── rail.tsx
│   │   │   │   ├── segment.tsx
│   │   │   │   ├── series-tag.ts
│   │   │   │   ├── side-panel.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── spinner.tsx
│   │   │   │   ├── tip-host.tsx
│   │   │   │   ├── tip.ts
│   │   │   │   └── toggle.tsx
│   │   │   ├── styles/  # global CSS
│   │   │   │   ├── base.css
│   │   │   │   ├── cast.css
│   │   │   │   ├── detail.css
│   │   │   │   ├── dock.css
│   │   │   │   ├── entrance.css
│   │   │   │   ├── home.css
│   │   │   │   ├── index.css
│   │   │   │   ├── media.css
│   │   │   │   ├── person.css
│   │   │   │   ├── seasons.css
│   │   │   │   ├── skeleton.css
│   │   │   │   ├── springs.css
│   │   │   │   ├── tip.css
│   │   │   │   └── type.css
│   │   │   ├── themes/  # framework temaları
│   │   │   │   ├── dock.motion.ts
│   │   │   │   ├── dock.ts
│   │   │   │   ├── framework.ts
│   │   │   │   ├── spotlight.ts
│   │   │   │   └── ui.ts
│   │   │   ├── tokens/  # TypeScript tasarım token'ları
│   │   │   │   ├── backdrop.ts
│   │   │   │   ├── colour.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── layout.ts
│   │   │   │   ├── motion.ts
│   │   │   │   ├── pages.ts
│   │   │   │   ├── recipe.ts
│   │   │   │   ├── shape.ts
│   │   │   │   ├── surface.ts
│   │   │   │   └── type.ts
│   │   │   └── provider.tsx
│   │   ├── features/  # ürünün yaptığı işler, feature başına klasör
│   │   │   ├── account/
│   │   │   │   ├── overview/
│   │   │   │   │   ├── films.tsx
│   │   │   │   │   ├── queries.ts
│   │   │   │   │   ├── series.tsx
│   │   │   │   │   └── skeleton.tsx
│   │   │   │   ├── actions.ts
│   │   │   │   ├── activity.tsx
│   │   │   │   ├── ahead.ts
│   │   │   │   ├── avatar.tsx
│   │   │   │   ├── bio.surface.tsx
│   │   │   │   ├── bio.tsx
│   │   │   │   ├── blocked.tsx
│   │   │   │   ├── chrome.tsx
│   │   │   │   ├── classes.ts
│   │   │   │   ├── content.tsx
│   │   │   │   ├── hero.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── pages.ts
│   │   │   │   ├── provider.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── ratings.tsx
│   │   │   │   ├── setup.surface.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── tabs.tsx
│   │   │   │   ├── theme.tsx
│   │   │   │   └── title.tsx
│   │   │   ├── auth/
│   │   │   │   ├── api.ts
│   │   │   │   ├── client.model.ts
│   │   │   │   ├── provider.tsx
│   │   │   │   ├── sign-in.surface.tsx
│   │   │   │   └── verification.surface.tsx
│   │   │   ├── company/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── classes.ts
│   │   │   │   ├── load.ts
│   │   │   │   ├── queries.ts
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── theme.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── detail/
│   │   │   │   ├── awards/
│   │   │   │   │   ├── model.ts
│   │   │   │   │   ├── panel.tsx
│   │   │   │   │   ├── parts.tsx
│   │   │   │   │   └── view.tsx
│   │   │   │   ├── artwork.tsx
│   │   │   │   ├── house-lights.tsx
│   │   │   │   ├── image.dialog.tsx
│   │   │   │   ├── intermission.tsx
│   │   │   │   ├── light.ts
│   │   │   │   ├── next.tsx
│   │   │   │   ├── page.model.ts
│   │   │   │   ├── theme.tsx
│   │   │   │   └── video.dialog.tsx
│   │   │   ├── diary/
│   │   │   │   ├── journey.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── months.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── skeleton.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── feed/
│   │   │   │   ├── address.ts
│   │   │   │   ├── chrome.tsx
│   │   │   │   ├── extras.tsx
│   │   │   │   ├── fresh.ts
│   │   │   │   ├── load.ts
│   │   │   │   ├── side.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── view.tsx
│   │   │   │   └── weave.ts
│   │   │   ├── follows/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── api.ts
│   │   │   │   ├── client.model.ts
│   │   │   │   ├── follows.surface.tsx
│   │   │   │   ├── hooks.ts
│   │   │   │   ├── member-follow.tsx
│   │   │   │   └── social-proof.tsx
│   │   │   ├── hold/
│   │   │   │   ├── actions.ts
│   │   │   │   └── hold.tsx
│   │   │   ├── home/
│   │   │   │   ├── chrome.tsx
│   │   │   │   ├── classes.ts
│   │   │   │   ├── community.tsx
│   │   │   │   ├── films.tsx
│   │   │   │   ├── for-you.tsx
│   │   │   │   ├── guest.tsx
│   │   │   │   ├── library.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── parts.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── reel.tsx
│   │   │   │   ├── reviews.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── theme.tsx
│   │   │   │   ├── trailers.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── legal/
│   │   │   │   ├── documents.ts
│   │   │   │   ├── theme.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── letterboxd/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── hooks.ts
│   │   │   │   ├── import.ts
│   │   │   │   ├── panel.tsx
│   │   │   │   └── zip.ts
│   │   │   ├── library/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── drawer.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── queries.ts
│   │   │   │   ├── series.tsx
│   │   │   │   ├── shelf.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── toolbar.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── feed/
│   │   │   │   └── weave.test.ts
│   │   │   ├── lists/
│   │   │   │   ├── picker/
│   │   │   │   │   ├── surface.tsx
│   │   │   │   │   ├── toolbar.tsx
│   │   │   │   │   └── view.ts
│   │   │   │   ├── actions.ts
│   │   │   │   ├── buttons.tsx
│   │   │   │   ├── classes.ts
│   │   │   │   ├── detail.tsx
│   │   │   │   ├── form.surface.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── order.surface.tsx
│   │   │   │   ├── popular.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── shelf.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── log/
│   │   │   │   ├── movie/
│   │   │   │   │   ├── actions.ts
│   │   │   │   │   ├── log.surface.tsx
│   │   │   │   │   └── state.tsx
│   │   │   │   ├── series/
│   │   │   │   │   ├── actions.ts
│   │   │   │   │   ├── log.surface.tsx
│   │   │   │   │   ├── picker.tsx
│   │   │   │   │   └── state.tsx
│   │   │   │   ├── cache.ts
│   │   │   │   ├── form.tsx
│   │   │   │   └── open-title.ts
│   │   │   ├── moderation/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── load.ts
│   │   │   │   ├── queries.ts
│   │   │   │   └── view.tsx
│   │   │   ├── notifications/
│   │   │   │   ├── api.ts
│   │   │   │   ├── changes.ts
│   │   │   │   ├── model.ts
│   │   │   │   └── notifications.surface.tsx
│   │   │   ├── person/
│   │   │   │   ├── ages.tsx
│   │   │   │   ├── chrome.tsx
│   │   │   │   ├── cover.tsx
│   │   │   │   ├── films.tsx
│   │   │   │   ├── lead.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── page.model.ts
│   │   │   │   ├── queries.ts
│   │   │   │   ├── sections.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── theme.tsx
│   │   │   │   └── view.tsx
│   │   │   ├── posts/
│   │   │   │   ├── account.tsx
│   │   │   │   ├── actions.ts
│   │   │   │   ├── api.ts
│   │   │   │   ├── attachment.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── classes.ts
│   │   │   │   ├── composer/
│   │   │   │   │   ├── inline.tsx
│   │   │   │   │   ├── model.ts
│   │   │   │   │   ├── parts.tsx
│   │   │   │   │   └── surface.tsx
│   │   │   │   ├── events.ts
│   │   │   │   ├── hooks.ts
│   │   │   │   ├── list.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── page.ts
│   │   │   │   ├── pictures.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── skeleton.tsx
│   │   │   │   └── thread.tsx
│   │   │   ├── reviews/
│   │   │   │   ├── replies/
│   │   │   │   │   ├── panel.tsx
│   │   │   │   │   ├── replies.tsx
│   │   │   │   │   └── row.tsx
│   │   │   │   ├── actions.ts
│   │   │   │   ├── card.tsx
│   │   │   │   ├── controls.tsx
│   │   │   │   ├── editor.surface.tsx
│   │   │   │   ├── feed.tsx
│   │   │   │   ├── load.ts
│   │   │   │   ├── marks.tsx
│   │   │   │   ├── queries.ts
│   │   │   │   ├── rating.tsx
│   │   │   │   ├── review.surface.tsx
│   │   │   │   ├── series.tsx
│   │   │   │   ├── skeleton.tsx
│   │   │   │   ├── spoiler.ts
│   │   │   │   └── view.tsx
│   │   │   ├── safety/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── hooks.ts
│   │   │   │   ├── people.tsx
│   │   │   │   └── safety.surface.tsx
│   │   │   ├── search/
│   │   │   │   ├── arrange.ts
│   │   │   │   ├── command.tsx
│   │   │   │   ├── panel.tsx
│   │   │   │   ├── results.tsx
│   │   │   │   ├── scopes.ts
│   │   │   │   ├── sections.tsx
│   │   │   │   ├── theme.tsx
│   │   │   │   └── use-search.ts
│   │   │   ├── settings/
│   │   │   │   ├── identity.tsx
│   │   │   │   ├── notifications.tsx
│   │   │   │   ├── panel.tsx
│   │   │   │   ├── passkeys.tsx
│   │   │   │   ├── providers.tsx
│   │   │   │   ├── security.tsx
│   │   │   │   ├── sessions.tsx
│   │   │   │   ├── upload.ts
│   │   │   │   └── view.tsx
│   │   │   ├── spotlight/
│   │   │   │   ├── actions.ts
│   │   │   │   ├── cards.tsx
│   │   │   │   ├── command.tsx
│   │   │   │   ├── lookups.ts
│   │   │   │   ├── places.ts
│   │   │   │   ├── sentences.ts
│   │   │   │   ├── shrink-hold.ts
│   │   │   │   ├── spotlight.surface.tsx
│   │   │   │   └── steady.tsx
│   │   │   ├── title/
│   │   │   │   ├── movie/
│   │   │   │   │   ├── actions.ts
│   │   │   │   │   ├── chrome.tsx
│   │   │   │   │   ├── collection.tsx
│   │   │   │   │   ├── hero.tsx
│   │   │   │   │   ├── load.ts
│   │   │   │   │   ├── log.tsx
│   │   │   │   │   ├── providers.surface.tsx
│   │   │   │   │   ├── queries.ts
│   │   │   │   │   ├── reel.tsx
│   │   │   │   │   ├── region.ts
│   │   │   │   │   ├── reviews.tsx
│   │   │   │   │   ├── share-image.ts
│   │   │   │   │   ├── skeleton.tsx
│   │   │   │   │   └── view.tsx
│   │   │   │   ├── series/
│   │   │   │   │   ├── chrome.tsx
│   │   │   │   │   ├── hero.tsx
│   │   │   │   │   ├── load.ts
│   │   │   │   │   ├── log.tsx
│   │   │   │   │   ├── marks.tsx
│   │   │   │   │   ├── page.model.ts
│   │   │   │   │   ├── poster.tsx
│   │   │   │   │   ├── queries.ts
│   │   │   │   │   ├── rails.tsx
│   │   │   │   │   ├── reviews.tsx
│   │   │   │   │   ├── season.view.tsx
│   │   │   │   │   ├── seasons.tsx
│   │   │   │   │   ├── share-image.ts
│   │   │   │   │   ├── skeleton.tsx
│   │   │   │   │   └── view.tsx
│   │   │   │   └── shared/
│   │   │   │       ├── chorus/
│   │   │   │       │   ├── form.ts
│   │   │   │       │   ├── model.ts
│   │   │   │       │   └── view.tsx
│   │   │   │       ├── feature.tsx
│   │   │   │       ├── dock.tsx
│   │   │   │       ├── gallery.tsx
│   │   │   │       ├── layout.tsx
│   │   │   │       ├── lead.tsx
│   │   │   │       ├── maker.tsx
│   │   │   │       ├── page.skeleton.tsx
│   │   │   │       ├── page.tsx
│   │   │   │       ├── people.dialog.tsx
│   │   │   │       ├── people.tsx
│   │   │   │       ├── projection.tsx
│   │   │   │       ├── ratings.tsx
│   │   │   │       ├── reviews.skeleton.tsx
│   │   │   │       ├── reviews.tsx
│   │   │   │       ├── screen.tsx
│   │   │   │       ├── share-card.tsx
│   │   │   │       ├── skeleton.tsx
│   │   │   │       ├── stage.tsx
│   │   │   │       └── views.tsx
│   │   │   └── surfaces/
│   │   │       ├── draft.tsx
│   │   │       └── handles.ts
│   │   ├── lib/  # router, link, head, action, istek
│   │   │   ├── actions.ts
│   │   │   ├── backdrop-store.ts
│   │   │   ├── errors.ts
│   │   │   ├── feedback.ts
│   │   │   ├── head.tsx
│   │   │   ├── http.ts
│   │   │   ├── link.tsx
│   │   │   ├── router.ts
│   │   │   └── stale.ts
│   │   ├── motion/  # animasyon katmanı
│   │   │   ├── choreography/
│   │   │   │   ├── berth.ts
│   │   │   │   ├── carry.ts
│   │   │   │   ├── choreo.ts
│   │   │   │   ├── disc.ts
│   │   │   │   ├── drop.ts
│   │   │   │   ├── frame.ts
│   │   │   │   ├── glide.ts
│   │   │   │   ├── hand-off.ts
│   │   │   │   ├── lamp.ts
│   │   │   │   ├── pace.ts
│   │   │   │   ├── recede.ts
│   │   │   │   ├── screening.ts
│   │   │   │   ├── slide.ts
│   │   │   │   ├── stage.tsx
│   │   │   │   ├── tempo.ts
│   │   │   │   └── veil.ts
│   │   │   ├── core/
│   │   │   │   ├── engine.ts
│   │   │   │   ├── math.ts
│   │   │   │   ├── react.tsx
│   │   │   │   └── scroll.ts
│   │   │   ├── cursor/
│   │   │   │   ├── cursor.css
│   │   │   │   ├── cursor.tsx
│   │   │   │   ├── physics.ts
│   │   │   │   ├── props.ts
│   │   │   │   └── resolve.ts
│   │   │   ├── effects/
│   │   │   │   ├── ages.css
│   │   │   │   ├── ages.ts
│   │   │   │   ├── chorus.css
│   │   │   │   ├── curtain.css
│   │   │   │   ├── edge.css
│   │   │   │   ├── read.css
│   │   │   │   └── read.tsx
│   │   │   ├── webgl/
│   │   │   │   ├── beam.ts
│   │   │   │   ├── dusk.ts
│   │   │   │   ├── gl.ts
│   │   │   │   ├── hues.ts
│   │   │   │   ├── loan.ts
│   │   │   │   ├── projection.tsx
│   │   │   │   ├── projector.ts
│   │   │   │   └── sketch.ts
│   │   │   ├── index.ts
│   │   │   └── motion.ts
│   │   ├── server/  # loader'dan backend'e giden yol, header'lar
│   │   │   ├── backend.server.ts
│   │   │   ├── edge.ts
│   │   │   ├── reports.ts
│   │   │   ├── request.ts
│   │   │   └── services.ts
│   │   └── main.ts
│   ├── .env.example
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── react-router.config.ts
│   ├── stylelint.config.mjs
│   ├── tsconfig.json
│   └── vite.config.ts
├── scripts/  # iki tarafı birlikte başlatır
│   └── run.mjs
├── shared/  # iki tarafın ortak tip, limit ve saf yardımcıları
│   ├── src/
│   │   ├── features/  # feature modelleri
│   │   │   ├── account/
│   │   │   │   ├── links.ts
│   │   │   │   └── model.ts
│   │   │   ├── auth/
│   │   │   │   └── model.ts
│   │   │   ├── company/
│   │   │   │   └── model.ts
│   │   │   ├── detail/
│   │   │   │   ├── focus.ts
│   │   │   │   └── model.ts
│   │   │   ├── diary/
│   │   │   │   └── model.ts
│   │   │   ├── follows/
│   │   │   │   └── model.ts
│   │   │   ├── hold/
│   │   │   │   └── model.ts
│   │   │   ├── home/
│   │   │   │   └── model.ts
│   │   │   ├── letterboxd/
│   │   │   │   ├── csv.ts
│   │   │   │   └── model.ts
│   │   │   ├── library/
│   │   │   │   └── model.ts
│   │   │   ├── lists/
│   │   │   │   └── model.ts
│   │   │   ├── log/
│   │   │   │   ├── movie/
│   │   │   │   │   └── model.ts
│   │   │   │   ├── series/
│   │   │   │   │   ├── model.ts
│   │   │   │   │   └── progress.ts
│   │   │   │   └── model.ts
│   │   │   ├── moderation/
│   │   │   │   └── model.ts
│   │   │   ├── movie/
│   │   │   │   └── model.ts
│   │   │   ├── person/
│   │   │   │   ├── credits.ts
│   │   │   │   ├── headline.ts
│   │   │   │   └── model.ts
│   │   │   ├── posts/
│   │   │   │   └── model.ts
│   │   │   ├── reviews/
│   │   │   │   └── model.ts
│   │   │   ├── safety/
│   │   │   │   └── model.ts
│   │   │   ├── search/
│   │   │   │   └── model.ts
│   │   │   ├── series/
│   │   │   │   └── model.ts
│   │   │   ├── settings/
│   │   │   │   └── media.ts
│   │   │   └── spotlight/
│   │   │       └── model.ts
│   │   └── lib/  # ortak yardımcılar
│   │       ├── array.ts
│   │       ├── device.ts
│   │       ├── endpoint.ts
│   │       ├── format.ts
│   │       ├── params.ts
│   │       ├── result.ts
│   │       ├── site.ts
│   │       ├── tmdb.rules.ts
│   │       ├── tmdb.schemas.ts
│   │       └── tmdb.ts
│   ├── eslint.config.mjs
│   ├── package.json
│   └── tsconfig.json
├── .gitignore
├── .prettierignore
├── package-lock.json
├── package.json
├── README.md
├── tests/  # bütün web testleri
│   └── all.test.ts
├── tsconfig.base.json
└── vitest.config.ts
```
