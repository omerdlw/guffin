import { FILMS } from "./catalog.films.mjs";
import { SERIES } from "./catalog.series.mjs";
import { createRandom, hash } from "./random.mjs";

const DAY = 86_400_000;
const FILM_GENRES = [
  18, 35, 28, 53, 80, 878, 27, 10749, 12, 14, 16, 9648, 10751, 36, 10752, 99,
  10402, 37,
];
const TV_GENRES = [18, 35, 80, 10765, 10759, 9648, 16, 10768, 99, 10751, 37];
const TURKISH = /[şğıçöüİŞĞÇÖÜ]/;
const day = (time) => new Date(time).toISOString().slice(0, 10);

function genresFor(random, pool, count) {
  const out = new Set();
  while (out.size < count)
    out.add(
      pool[
        Math.min(
          pool.length - 1,
          Math.floor(random.next() ** 1.7 * pool.length),
        )
      ],
    );
  return [...out];
}

export function buildFixture({
  now = Date.now(),
  films = FILMS,
  series = SERIES,
} = {}) {
  const today = day(now);
  const movies = [];
  films.forEach(([title, year], index) => {
    const random = createRandom(hash(`film:${title}:${year}`));
    const release = `${year}-${String(random.int(1, 12)).padStart(2, "0")}-${String(random.int(1, 28)).padStart(2, "0")}`;
    if (release > today) return;
    const rank = index / films.length;
    movies.push({
      backdrop: `/fixture-backdrop-${index}.jpg`,
      cast: [`Actor ${index}a`, `Actor ${index}b`],
      countries: TURKISH.test(title) ? ["TR"] : ["US"],
      directors: [`Director ${Math.floor(index / 3)}`],
      genres: genresFor(random, FILM_GENRES, random.int(1, 3)),
      id: 1_000_000 + index,
      language: TURKISH.test(title)
        ? "tr"
        : random.chance(0.15)
          ? random.pick(["fr", "ja", "ko", "es", "de", "it"])
          : "en",
      originalTitle: title,
      popularity: Math.round(random.lognormal(30, 0.8)),
      poster: `/fixture-poster-${index}.jpg`,
      release,
      runtime: random.int(85, 165),
      status: "Released",
      title,
      voteAverage: Math.round(random.between(6.2, 8.7) * 10) / 10,
      votes: Math.max(
        30,
        Math.round(random.lognormal(4000 * (1 - rank) + 300, 0.9)),
      ),
    });
  });

  const shows = [];
  series.forEach(([title, year], index) => {
    const random = createRandom(hash(`series:${title}:${year}`));
    let air = Date.parse(
      `${year}-${String(random.int(1, 12)).padStart(2, "0")}-${String(random.int(1, 28)).padStart(2, "0")}T12:00:00Z`,
    );
    if (air > now) return;
    const release = day(air);
    const seasonCount = random.int(1, 6);
    const binge = year >= 2015 && random.chance(0.6);
    const seasons = [];
    for (let number = 1; number <= seasonCount && air <= now; number += 1) {
      const total = random.int(6, 16);
      const dates = [];
      for (let e = 0; e < total; e += 1) {
        const at = binge ? air : air + e * 7 * DAY;
        if (at <= now) dates.push(day(at));
      }
      if (dates.length === 0) break;
      seasons.push({
        air: day(air),
        dates: now - air < 1300 * DAY ? dates : null,
        episodes: dates.length,
        number,
      });
      air += random.int(300, 520) * DAY;
    }
    shows.push({
      backdrop: `/fixture-series-backdrop-${index}.jpg`,
      cast: [`Series actor ${index}`],
      countries: TURKISH.test(title) ? ["TR"] : ["US"],
      creators: [`Creator ${index}`],
      ended: random.chance(0.5),
      genres: genresFor(random, TV_GENRES, random.int(1, 3)),
      id: 2_000_000 + index,
      language: TURKISH.test(title)
        ? "tr"
        : random.chance(0.2)
          ? random.pick(["ja", "ko", "es", "de"])
          : "en",
      networks: ["Network"],
      originalTitle: title,
      popularity: Math.round(random.lognormal(40, 0.8)),
      poster: `/fixture-series-poster-${index}.jpg`,
      release,
      runtime: random.pick([24, 30, 45, 55, 60]),
      seasons,
      status: "Returning Series",
      title,
      voteAverage: Math.round(random.between(7, 8.9) * 10) / 10,
      votes: Math.max(
        20,
        Math.round(
          random.lognormal(2000 * (1 - index / series.length) + 150, 0.9),
        ),
      ),
    });
  });
  movies.sort((a, b) => b.votes - a.votes || a.id - b.id);
  shows.sort((a, b) => b.votes - a.votes || a.id - b.id);
  return { generatedAt: new Date(now).toISOString(), movies, series: shows };
}
