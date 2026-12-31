import { randomUUID } from "node:crypto";
import { clamp } from "./library.mjs";
import { genreWord } from "./text.mjs";
import { DAY } from "./world.mjs";

export function slugify(title) {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i")
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 70)
      .replace(/^-+|-+$/g, "") || "list"
  );
}

const BACK = new Set([1930, 1940, 1960, 1990, 2010]);
function decadeTitle(template, decade) {
  const back = BACK.has(decade);
  return template
    .replace(
      "{decade}s",
      decade >= 2000 ? `${decade}s` : `${String(decade).slice(2)}s`,
    )
    .replace("{decade}", String(decade))
    .replace("{lar}", back ? "lar" : "ler")
    .replace("{in}", back ? "ın" : "in")
    .replace("{dan}", back ? "dan" : "den");
}

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const T = {
  en: {
    genre: [
      "{genre} favourites",
      "Best {genre}",
      "{genre} I'd recommend to anyone",
      "My {genre} canon",
      "Essential {genre}",
    ],
    decade: [
      "Best of the {decade}s",
      "{decade}s favourites",
      "Great films from the {decade}s",
    ],
    year: [
      "My {year} ranked",
      "Top 10 of {year}",
      "Best films of {year}",
      "{year} in film, ranked",
    ],
    director: [
      "{director} ranked",
      "Every {director} film I've seen, ranked",
      "{director}, ranked",
    ],
    allTime: [
      "My top {n} films of all time",
      "All-time favourites",
      "Films that made me love cinema",
    ],
    mood: [
      [
        "Comfort movies",
        (f, s) =>
          s.felt >= 4 &&
          (f.taste.includes(35) ||
            f.facets.includes("family") ||
            f.taste.includes(10749)),
      ],
      [
        "Films that made me cry",
        (f, s) =>
          s.felt >= 4 && (f.taste.includes(18) || f.taste.includes(10749)),
      ],
      [
        "Mind-bending films",
        (f, s) =>
          s.felt >= 3.5 && (f.taste.includes(878) || f.taste.includes(9648)),
      ],
      [
        "Watch with the lights off",
        (f, s) => s.felt >= 3.5 && f.taste.includes(27),
      ],
      ["Underrated gems", (f, s) => s.felt >= 4 && f.fame < 0.55],
      [
        "Feel-good movies",
        (f, s) =>
          s.felt >= 3.5 && (f.taste.includes(35) || f.taste.includes(10751)),
      ],
      [
        "Perfect Sunday afternoon films",
        (f, s) => s.felt >= 3.5 && !f.taste.includes(27),
      ],
      [
        "Animation for grown-ups",
        (f, s) => s.felt >= 4 && f.taste.includes(16),
      ],
      [
        "World cinema starter pack",
        (f, s) =>
          s.felt >= 4 &&
          (f.facets.includes("world") || f.facets.includes("korean")),
      ],
      [
        "Classics worth the hype",
        (f, s) => s.felt >= 4 && f.facets.includes("classic"),
      ],
      ["Best endings", (f, s) => s.felt >= 4.5],
      [
        "Films I'll never rewatch (but you should watch once)",
        (f, s) =>
          s.felt >= 3.5 &&
          (f.taste.includes(10752) || f.taste.includes(18)) &&
          f.voteAverage >= 7.8,
      ],
      ["Biggest disappointments", (f, s) => s.felt <= 2.5 && f.fame > 0.6],
    ],
    watchlist: [
      "Watchlist for {season}",
      "To watch next",
      "Catching up on these",
      "Blind spots I need to fix",
    ],
    seasons: { 0: "winter", 1: "spring", 2: "summer", 3: "autumn" },
    seriesGenre: [
      "Best {genre} shows",
      "{genre} series worth your time",
      "Binge-worthy {genre}",
    ],
    seriesMood: [
      ["Favourite TV shows", (show, s) => s.felt >= 4],
      ["Shows that never miss", (show, s) => s.felt >= 4.5 && s.finished],
      ["Comfort shows", (show, s) => s.felt >= 4 && show.taste.includes(35)],
      ["Best finales", (show, s) => s.finished && s.felt >= 4.5],
      [
        "Miniseries worth it",
        (show, s) => s.felt >= 4 && show.plan.total <= 12,
      ],
      [
        "Anime I'd recommend",
        (show, s) => s.felt >= 4 && show.facets.includes("anime"),
      ],
      [
        "K-dramas to start with",
        (show, s) => s.felt >= 4 && show.facets.includes("korean"),
      ],
      [
        "Crime shows with the best writing",
        (show, s) => s.felt >= 4 && show.taste.includes(80),
      ],
      ["Currently watching", (show, s) => !s.finished && s.felt >= 3],
      ["Shows I dropped", (show, s) => !s.finished && s.felt <= 2.5],
      [
        "Shows to binge in one weekend",
        (show, s) => s.felt >= 4 && show.plan.total <= 20,
      ],
      [
        "Sci-fi series worth your time",
        (show, s) => s.felt >= 4 && show.taste.includes(878),
      ],
    ],
    seriesRanked: [
      "My top {n} shows",
      "Best TV I've ever watched",
      "TV canon, ranked",
    ],
    describe: {
      genre: [
        "The {genre} I keep coming back to.",
        "If you're new to {genre}, start here.",
        "",
        "Updated whenever I find a new one.",
      ],
      decade: [
        "A decade I'll always defend.",
        "",
        "No particular order, just love.",
      ],
      year: [
        "Ranked as of now, will probably change.",
        "What a year.",
        "",
        "Only counting what I actually saw.",
      ],
      director: [
        "From best to least best. There's no bad one.",
        "",
        "Ranked after a full rewatch.",
      ],
      allTime: [
        "This changes every few months.",
        "",
        "Ask me again tomorrow and it'll be different.",
      ],
      mood: [
        "",
        "Exactly what it says.",
        "For when you need it.",
        "Recommendations welcome.",
      ],
      watchlist: ["", "Hold me to it.", "Taking suggestions."],
      series: [
        "",
        "Television at its best.",
        "In no particular order.",
        "Watch these, thank me later.",
      ],
    },
  },
  tr: {
    genre: [
      "En sevdiğim {genre} filmleri",
      "{genre} favorilerim",
      "Herkese önereceğim {genre} filmleri",
    ],
    decade: [
      "{decade}'{lar}{in} en iyileri",
      "{decade}'{lar}{dan} favorilerim",
    ],
    year: [
      "{year} sıralamam",
      "{year} yılının en iyileri",
      "{year} yılında izlediklerim, sıralı",
    ],
    director: ["{director} sıralaması", "{director} filmleri, sıralı"],
    allTime: [
      "Tüm zamanların en iyi {n} filmi",
      "Favori filmlerim",
      "Sinemayı sevdiren filmler",
    ],
    mood: [
      [
        "Kafa dağıtmalık filmler",
        (f, s) =>
          s.felt >= 3.5 &&
          (f.taste.includes(35) || f.facets.includes("family")),
      ],
      ["Ağlatan filmler", (f, s) => s.felt >= 4 && f.taste.includes(18)],
      [
        "Beyin yakan filmler",
        (f, s) =>
          s.felt >= 3.5 && (f.taste.includes(878) || f.taste.includes(9648)),
      ],
      [
        "Gece izlenmeyecek korku filmleri",
        (f, s) => s.felt >= 3.5 && f.taste.includes(27),
      ],
      [
        "Az bilinen ama çok iyi filmler",
        (f, s) => s.felt >= 4 && f.fame < 0.55,
      ],
      [
        "Türk sinemasından seçmeler",
        (f, s) => s.felt >= 3.5 && f.facets.includes("turkish"),
      ],
      [
        "Pazar akşamı filmleri",
        (f, s) => s.felt >= 3.5 && !f.taste.includes(27),
      ],
      ["En iyi finaller", (f, s) => s.felt >= 4.5],
    ],
    watchlist: ["İzlenecekler", "Sırada bekleyenler", "Kaçırdığım filmler"],
    seasons: { 0: "kış", 1: "bahar", 2: "yaz", 3: "sonbahar" },
    seriesGenre: [
      "En iyi {genre} dizileri",
      "İzlenmesi gereken {genre} dizileri",
    ],
    seriesMood: [
      ["Favori dizilerim", (show, s) => s.felt >= 4],
      ["Hiç sıkmayan diziler", (show, s) => s.felt >= 4.5 && s.finished],
      [
        "Tekrar tekrar izlediğim diziler",
        (show, s) => s.felt >= 4 && show.taste.includes(35),
      ],
      [
        "Bir hafta sonunda biten diziler",
        (show, s) => s.felt >= 4 && show.plan.total <= 20,
      ],
      [
        "Türk dizilerinden seçmeler",
        (show, s) => s.felt >= 3.5 && show.facets.includes("turkish"),
      ],
      [
        "Kore dizisine başlamak isteyenlere",
        (show, s) => s.felt >= 4 && show.facets.includes("korean"),
      ],
      ["Şu an izlediklerim", (show, s) => !s.finished && s.felt >= 3],
      ["Yarıda bıraktığım diziler", (show, s) => !s.finished && s.felt <= 2.5],
    ],
    seriesRanked: ["En sevdiğim {n} dizi", "Tüm zamanların en iyi dizileri"],
    describe: {
      genre: [
        "",
        "Sürekli döndüğüm filmler.",
        "Yeni başlayanlar buradan başlasın.",
      ],
      decade: ["", "Her zaman savunacağım bir dönem."],
      year: ["", "Şimdilik böyle, değişebilir.", "Ne yıldı ama."],
      director: ["", "En iyiden en az iyiye. Kötüsü yok."],
      allTime: ["", "Birkaç ayda bir değişiyor."],
      mood: ["", "Tam olarak adı gibi.", "Önerilere açığım."],
      watchlist: ["", "Sözüm söz."],
      series: ["", "Televizyonun en iyi hâli.", "Sırası önemli değil."],
    },
  },
};

export function listsFor(ctx, scope) {
  const { random, iso } = ctx;
  const { p, rhythm, emit, activity, until } = scope;
  const lang = p.language === "tr" && random.chance(0.75) ? "tr" : "en";
  const t = T[lang];
  const base = clamp(
    Math.round(
      random.lognormal(Math.max(0.3, p.arch.lists * Math.sqrt(p.scale)), 0.6),
    ),
    0,
    40,
  );
  if (base === 0 && !random.chance(0.15)) return;

  const films = [...p.films.entries()].map(([idx, state]) => ({
    film: ctx.world.movies[idx],
    state,
  }));
  const shows = [...p.shows.values()].map((state) => ({
    film: state.show,
    state,
  }));
  const taken = new Set();
  const made = [];
  const ideas = [];
  const describe = (key) => random.pick(t.describe[key] ?? [""]);

  const rankedBy = (items) =>
    [...items].sort(
      (a, b) => b.state.felt - a.state.felt || b.film.fame - a.film.fame,
    );
  const byGenre = new Map();
  for (const item of films) {
    for (const genre of item.film.taste) {
      if (!byGenre.has(genre)) byGenre.set(genre, []);
      byGenre.get(genre).push(item);
    }
  }
  for (const genre of p.taste.loves) {
    const pool = (byGenre.get(genre) ?? []).filter(
      (item) => item.state.felt >= 4,
    );
    if (pool.length >= 6) {
      const word = genreWord(lang, genre);
      ideas.push({
        desc: describe("genre").replace("{genre}", word),
        items: rankedBy(pool),
        kind: "movie",
        ranked: random.chance(0.35),
        title: cap(random.pick(t.genre).replace("{genre}", word)),
        weight: 3,
      });
    }
  }
  const decades = new Map();
  for (const item of films) {
    const decade = Math.floor(item.film.year / 10) * 10;
    if (!decades.has(decade)) decades.set(decade, []);
    decades.get(decade).push(item);
  }
  for (const [decade, pool] of decades) {
    const good = pool.filter((item) => item.state.felt >= 4);
    if (
      good.length >= 8 &&
      (decade < 2000 ? p.cinephile || random.chance(0.4) : random.chance(0.5))
    ) {
      ideas.push({
        desc: describe("decade"),
        items: rankedBy(good),
        kind: "movie",
        ranked: random.chance(0.3),
        title: decadeTitle(random.pick(t.decade), decade),
        weight: 1.6,
      });
    }
  }
  const firstYear = new Date(p.joinedAt).getUTCFullYear();
  const lastYear = new Date(until).getUTCFullYear();
  for (let year = firstYear - 1; year <= lastYear; year += 1) {
    const pool = films.filter(
      (item) => item.film.year === year && item.state.felt >= 3,
    );
    if (pool.length < 6) continue;
    const at = Date.UTC(year, 11, 20) + random.next() * 30 * DAY;
    if (at < p.joinedAt || at > until) continue;
    ideas.push({
      at,
      desc: describe("year"),
      items: rankedBy(pool),
      kind: "movie",
      ranked: true,
      title: random.pick(t.year).replace("{year}", String(year)),
      weight: 4,
      yearList: year,
    });
  }
  const directors = new Map();
  for (const item of films) {
    const director = item.film.directors?.[0];
    if (!director) continue;
    if (!directors.has(director)) directors.set(director, []);
    directors.get(director).push(item);
  }
  for (const [director, pool] of directors) {
    if (pool.length >= 4 && pool.some((item) => item.state.felt >= 4.5)) {
      ideas.push({
        desc: describe("director"),
        items: rankedBy(pool),
        kind: "movie",
        ranked: true,
        title: random.pick(t.director).replace("{director}", director),
        weight: 2.4,
      });
    }
  }
  const top = rankedBy(films.filter((item) => item.state.felt >= 4));
  if (top.length >= 10) {
    const n = random.pick([10, 10, 20, 25, 50]);
    ideas.push({
      desc: describe("allTime"),
      items: top.slice(0, n),
      kind: "movie",
      ranked: true,
      title: random
        .pick(t.allTime)
        .replace("{n}", String(Math.min(n, top.length))),
      weight: 3,
    });
  }
  for (const [title, test] of t.mood) {
    const pool = films.filter((item) => test(item.film, item.state));
    if (pool.length >= 6)
      ideas.push({
        desc: describe("mood"),
        items: rankedBy(pool),
        kind: "movie",
        ranked: false,
        title,
        weight: 1.3,
      });
  }
  const wishes = (p.movieWishes ?? []).map((wish) => ({
    film: wish.film,
    state: { felt: 3 },
  }));
  if (wishes.length >= 8) {
    const season = t.seasons[Math.floor(new Date(until).getUTCMonth() / 3) % 4];
    ideas.push({
      desc: describe("watchlist"),
      items: random.shuffle(wishes),
      kind: "movie",
      ranked: false,
      title: cap(random.pick(t.watchlist).replace("{season}", season)),
      weight: 1,
      wish: true,
    });
  }

  const seriesGenres = new Map();
  for (const item of shows) {
    for (const genre of item.film.taste) {
      if (!seriesGenres.has(genre)) seriesGenres.set(genre, []);
      seriesGenres.get(genre).push(item);
    }
  }
  const tv = 1.7 * (0.5 + p.taste.tvLean);
  for (const genre of p.taste.loves) {
    const pool = (seriesGenres.get(genre) ?? []).filter(
      (item) => item.state.felt >= 4,
    );
    if (pool.length >= 5) {
      const word = genreWord(lang, genre);
      ideas.push({
        desc: describe("series"),
        items: rankedBy(pool),
        kind: "series",
        ranked: random.chance(0.3),
        title: cap(random.pick(t.seriesGenre).replace("{genre}", word)),
        weight: 2.6 * tv,
      });
    }
  }
  for (const [title, test] of t.seriesMood) {
    const pool = shows.filter((item) => test(item.film, item.state));
    if (pool.length >= 5)
      ideas.push({
        desc: describe("series"),
        items: rankedBy(pool),
        kind: "series",
        ranked: false,
        title,
        weight: 1.6 * tv,
      });
  }
  const topShows = rankedBy(shows.filter((item) => item.state.felt >= 4));
  if (topShows.length >= 8) {
    const n = random.pick([10, 10, 15, 20]);
    ideas.push({
      desc: describe("series"),
      items: topShows.slice(0, n),
      kind: "series",
      ranked: true,
      title: random
        .pick(t.seriesRanked)
        .replace("{n}", String(Math.min(n, topShows.length))),
      weight: 3 * tv,
    });
  }

  const count = Math.max(1, base);
  for (const idea of random.weighted(
    ideas,
    (idea) => idea.weight,
    ideas.length,
  )) {
    if (made.length >= count) break;
    const slug = slugify(idea.title);
    if (taken.has(slug)) continue;
    taken.add(slug);
    let size = idea.items.length;
    if (!idea.ranked || size > 30)
      size = Math.min(
        size,
        clamp(Math.round(random.lognormal(16, 0.6)), 5, 120),
      );
    const items = idea.items.slice(0, size).map((item) => item.film);
    if (items.length < 4) continue;
    const firstSeen = Math.max(
      ...idea.items
        .slice(0, size)
        .map(
          (item) =>
            p.films.get(item.film.idx)?.at ??
            item.state.startedAt ??
            p.joinedAt,
        ),
    );
    const from = Math.max(
      p.joinedAt,
      idea.wish ? p.joinedAt : Math.min(firstSeen, until - DAY),
    );
    const createdAt = idea.at ?? rhythm.sample(from, until);
    const growth =
      idea.yearList || idea.ranked ? 0.01 : random.chance(0.5) ? 0.03 : 0.6;
    const span = Math.max(DAY, until - createdAt);
    made.push({
      createdAt,
      desc: idea.desc,
      growth,
      items,
      kind: idea.kind,
      ranked: idea.ranked,
      slug,
      span,
      title: idea.title.slice(0, 120),
    });
  }

  for (const list of made) {
    const id = randomUUID();
    const isPrivate = random.chance(0.07);
    let last = list.createdAt;
    list.items.forEach((title, index) => {
      const at = Math.min(
        until,
        list.createdAt + (list.span * list.growth * index) / list.items.length,
      );
      last = Math.max(last, at);
      emit("list_items", {
        backdrop_path: title.backdrop,
        created_at: iso(at),
        list_id: id,
        payload: {
          genre_ids: title.rawGenres,
          vote_average: title.voteAverage || null,
        },
        position: index + 1,
        poster_path: title.poster,
        release_date: title.release,
        title: title.title,
        tmdb_id: title.id,
        updated_at: iso(at),
      });
    });
    const first = list.items[0];
    emit("lists", {
      account_id: p.id,
      backdrop_path:
        list.items.find((title) => title.backdrop)?.backdrop ?? null,
      created_at: iso(list.createdAt),
      description: list.desc,
      id,
      is_private: isPrivate,
      is_ranked: list.ranked,
      items_count: list.items.length,
      kind: list.kind,
      likes_count: 0,
      poster_path: first.poster,
      reviews_count: 0,
      slug: list.slug,
      title: list.title,
      updated_at: iso(last),
    });
    if (!isPrivate) {
      activity("LIST_CREATED", `list:${id}`, list.createdAt, {
        list: id,
        payload: {
          poster_path: first.poster,
          slug: list.slug,
          title: list.title,
        },
      });
    }
    ctx.lists.push({
      createdAt: list.createdAt,
      id,
      isPrivate,
      items: list.items,
      kind: list.kind,
      language: lang,
      owner: p,
      poster: first.poster,
      quality:
        Math.exp(random.normal(0, 0.6)) *
        (list.desc ? 1.15 : 1) *
        Math.pow(list.items.length / 15, 0.2),
      slug: list.slug,
      title: list.title,
    });
  }
  scope.stats.lists = made.length;
}
