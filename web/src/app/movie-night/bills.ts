import type { Film, Watch } from "@/lib/types";
import type { Title } from "@/components/home/diary";
import { canonicalGenre } from "@/lib/palette";

// Aliases share a clause. More specific themes require several distinct clauses.
const themes: [string, string[][]][] = [
  ["Experiments that transform the body", [["body horror", "mutation"], ["experiment"], ["scientist"]]],
  ["Comets and time travel", [["comet"], ["time travel"]]],
  ["Cosmic horror and mutation", [["cosmic horror", "lovecraftian"], ["mutation"]]],
  ["Detective mysteries", [["detective", "private detective"], ["whodunit", "murder mystery"]]],
  ["Bank heists", [["bank robbery"], ["heist"]]],
  ["Astronauts on a space voyage", [["astronaut"], ["space travel", "space exploration"]]],
  ["Adoption", [["adoption"]]], ["Aliens", [["alien", "extraterrestrial"]]],
  ["Sibling relationships", [["sibling relationship"]]], ["Detectives", [["detective", "private detective"]]],
  ["Folk horror", [["folk horror"]]], ["Vampires", [["vampire"]]], ["Zombies", [["zombie", "zombie apocalypse"]]],
  ["Slashers", [["slasher"]]], ["Witches and witchcraft", [["witch", "witchcraft"]]],
  ["Time travel", [["time travel", "time loop"]]],
  ["Heists", [["heist"]]], ["Spies and espionage", [["spy", "espionage"]]], ["Serial killers", [["serial killer"]]],
  ["Coming of age", [["coming of age"]]], ["Christmas on screen", [["christmas"]]], ["Road trips", [["road trip"]]],
  ["Comic-book superheroes", [["superhero"], ["based on comic"]]], ["Artificial intelligence", [["artificial intelligence (a.i.)"]]],
  ["Survival horror", [["survival horror"]]], ["Martial arts", [["martial arts"]]], ["Parodies", [["spoof", "parody"]]], ["Musicals", [["musical"]]],
];
const specificSubjects = new Set(themes.filter(([, clauses]) => clauses.length > 1).map(([label]) => label));
const trilogies = [
  { name: "The Posterity Trilogy", ids: [577922, 872585, 1368337] },
  { name: "The X trilogy", ids: [760104, 949423, 1023922] },
];

type Source = Title & Pick<Film, "runtime" | "genres" | "keywords" | "director" | "actors" | "language" | "rated" | "collection">;
const names = (s: string | null) => s?.split(",").map(n => n.trim()).filter(Boolean) ?? [];

// Ghibli-produced features from the studio catalog, including co-productions.
const ghibli = new Set([
  10515, 12477, 8392, 16859, 15080, 11621, 21057, 15283, 37797, 128, 16198, 129,
  15370, 4935, 37933, 12429, 51739, 83389, 149870, 149871, 242828, 337703, 683127, 508883,
]);

function seriesName(film: Source) {
  if (ghibli.has(film.tmdb_id)) return "Studio Ghibli";
  if (film.collection === "MCU" || film.keywords.includes("marvel cinematic universe (mcu)")) return "Marvel";
  if (film.collection === "Miyazaki") return null;
  if (["The Batman Collection", "Joker Collection", "Aquaman Collection"].includes(film.collection ?? "") ||
      film.keywords.some(k => k === "dc extended universe (dceu)" || k === "dc universe (dcu)")) return "DC";
  return film.collection?.replace(/ Collection$/, "") || null;
}

export function nightCatalog(films: Source[], watches: Pick<Watch, "tmdb_id" | "rating" | "date">[]) {
  const log = Map.groupBy(watches, w => w.tmdb_id);
  const sharedDays = new Set(Array.from(Map.groupBy(watches, w => w.date))
    .filter(([, rows]) => new Set(rows.map(w => w.tmdb_id)).size > 1).map(([date]) => date));
  return films.flatMap(f => {
    const rows = log.get(f.tmdb_id) ?? [];
    const ratings = rows.flatMap(w => w.rating ?? []);
    if (!ratings.length || !f.runtime || f.runtime < 0) return [];
    const stars = ratings.reduce((sum, n) => sum + n, 0) / ratings.length / 20;
    if (stars < 4) return [];
    const directors = names(f.director);
    const actors = names(f.actors);
    const subjects = themes.filter(([, clauses]) => clauses.every(aliases => aliases.some(k => f.keywords.includes(k)))).map(([label]) => label);
    return [{
      tmdb_id: f.tmdb_id, title: f.title, year: f.year, poster: f.poster, slice: f.slice, minutes: f.runtime, stars,
      english: f.language === "en", family: ["G", "PG"].includes(f.rated ?? ""),
      genres: f.genres.map(canonicalGenre), directors, actors, keywords: f.keywords, subjects,
      series: seriesName(f),
      dates: [...new Set(rows.map(w => w.date).filter(d => sharedDays.has(d)))],
    }];
  });
}

export type NightFilm = ReturnType<typeof nightCatalog>[number];
export type Collection = { name: string; films: NightFilm[]; exact: boolean; minimum: number };

export function movieCollections(catalog: NightFilm[]): Collection[] {
  const menu: Collection[] = completeTrilogies(catalog).map(set => ({...set, exact: true, minimum: totalMinutes(set.films)}));
  const series = groupsBy(catalog.filter(film => film.series), film => film.series!);
  for (const members of series) {
    if (members.length < 2 || menu.some(set => set.exact && set.films.length === members.length &&
      members.every(film => set.films.includes(film)))) continue;
    const films = members.sort((a,b) => a.minutes - b.minutes);
    menu.push({ name: films[0].series!, films, exact: false, minimum: totalMinutes(films.slice(0,2)) });
  }
  return menu.sort((a,b) => a.name.localeCompare(b.name));
}

function completeTrilogies(catalog: NightFilm[]) {
  return trilogies.flatMap(({ name, ids }) => {
    const films = ids.flatMap(id => catalog.find(film => film.tmdb_id === id) ?? []);
    return films.length === ids.length ? [{ name, films }] : [];
  });
}

function releaseOrder(a: NightFilm, b: NightFilm) {
  const years = (a.year ?? Infinity) - (b.year ?? Infinity);
  if (years) return years;
  const trilogy = trilogies.find(set => set.ids.includes(a.tmdb_id) && set.ids.includes(b.tmdb_id));
  return trilogy ? trilogy.ids.indexOf(a.tmdb_id) - trilogy.ids.indexOf(b.tmdb_id) : 0;
}

function totalMinutes(films: NightFilm[]) {
  return films.reduce((sum, film) => sum + film.minutes, 0);
}

type Kind = "theme" | "director" | "series" | "actor" | "named" | "filter";
export type Bill = { kind: Kind; films: NightFilm[]; reason: string; coverage?: number; minutes: number; date?: string; fallback: boolean };

export const defaults = { minutes: 240, genre: "", people: [] as string[], keywords: [] as string[], english: true, decade: "", family: false };
export type Filters = typeof defaults;
export const decadeOf = (year: number | null) => year == null ? "" : year < 1980 ? "Before 1980" : Math.floor(year / 10) * 10 + "s";
function eligible(catalog: NightFilm[], f: Filters) {
  return catalog.filter(film => (!f.english || film.english) && (!f.family || film.family) &&
    (!f.decade || decadeOf(film.year) === f.decade) && (!f.genre || film.genres.includes(f.genre)))
    .sort((a, b) => a.minutes - b.minutes);
}

export type Facet = "people" | "keywords";
const creditTags = new Set(["beforecreditsstinger", "duringcreditsstinger", "aftercreditsstinger"]);
export type Choice = { value: string; count: number };

function hasTerm(film: NightFilm, facet: Facet, value: string) {
  return facet === "people" ? film.actors.includes(value) || film.directors.includes(value) : film.keywords.includes(value);
}

function matchesFacet(film: NightFilm, facet: Facet, f: Filters) {
  return !f[facet].length || f[facet].some(value => hasTerm(film, facet, value));
}

function matchingFilms(catalog: NightFilm[], f: Filters) {
  return eligible(catalog, f).filter(film => matchesFacet(film, "people", f) && matchesFacet(film, "keywords", f));
}

export function choices(catalog: NightFilm[], f: Filters, facet: Facet): Choice[] {
  const counts = new Map<string, number>();
  const other = facet === "people" ? "keywords" : "people";
  for (const film of eligible(catalog, f)) {
    if (film.minutes > f.minutes || !matchesFacet(film, other, f)) continue;
    const terms = facet === "people" ? [...film.actors, ...film.directors] : film.keywords;
    for (const value of new Set(terms)) {
      if (facet !== "keywords" || !creditTags.has(value)) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts].map(([value,count]) => ({value,count})).sort((a,b) => b.count - a.count || a.value.localeCompare(b.value));
}

type Group = { kind: Kind; films: NightFilm[]; reason: string; priority: number };
function keywordTitle(term: string) {
  if (term === "new york city") return "New York City";
  return themes.find(([, clauses]) => clauses.length === 1 && clauses[0].includes(term))?.[0]
    ?? term.charAt(0).toUpperCase() + term.slice(1);
}
function selectionReason(films: NightFilm[], f: Filters) {
  const list = (names: string[]) => names.length <= 2 ? names.join(" or ") : names[0] + " or " + (names.length - 1) + " others";
  const people = f.people.filter(value => films.some(film => hasTerm(film, "people", value)));
  const keywords = f.keywords.filter(value => films.some(film => hasTerm(film, "keywords", value)));
  const director = (film: NightFilm) => people.some(name => film.directors.includes(name));
  const actor = (film: NightFilm) => people.some(name => film.actors.includes(name));
  const prefix = films.every(actor) ? "With " : films.every(director) ? "By " : "Featuring or directed by ";
  const reason = [people.length && prefix + list(people), keywords.length && list(keywords.map(keywordTitle))].filter(Boolean).join(" · ");
  return { reason, coverage: people.length + keywords.length };
}

function connections(catalog: NightFilm[], f: Filters): Group[] {
  const films = eligible(catalog, f);
  const groups: Group[] = [];
  const links = new Map<string, Group>();
  function link(kind: Kind, reason: string, priority: number, film: NightFilm) {
    if (!links.has(reason)) links.set(reason, {kind, films: [], reason, priority});
    links.get(reason)!.films.push(film);
  }
  for (const film of films) {
    if (film.series) link("series", ["Marvel", "Studio Ghibli", "DC"].includes(film.series) ? film.series : film.series + " series", 1, film);
    for (const subject of film.subjects) link("theme", subject, specificSubjects.has(subject) ? 2 : 3, film);
    for (const actor of film.actors) link("actor", "With " + actor, 3, film);
    for (const director of film.directors) link("director", "By " + director, 3, film);
  }
  groups.push(...links.values());
  if (f.decade || f.family) groups.push({kind: "filter", films, priority: 4, reason: f.decade
    ? f.decade === "Before 1980" ? "Released before 1980" : "From the " + f.decade : "Rated G or PG"});
  for (const { name, films: named } of completeTrilogies(films)) {
    groups.push({ kind: "named", films: named, reason: name, priority: 0 });
  }
  return groups.sort((a,b) => a.priority - b.priority || a.films.length - b.films.length);
}

export function shortestRuntime(catalog: NightFilm[], f: Filters) {
  return matchingFilms(catalog, f)[0]?.minutes ?? Infinity;
}

export function shortestPair(catalog: NightFilm[], f: Filters) {
  const films = matchingFilms(catalog, f);
  return films.length < 2 ? Infinity : films[0].minutes + films[1].minutes;
}

function program(films: NightFilm[], kind: Kind, reason: string, fallback = false): Bill {
  const date = films[0].dates.find(day => films.every(film => film.dates.includes(day)));
  return { films: kind === "series" ? [...films].sort(releaseOrder) : films, kind, reason, minutes: totalMinutes(films), date, fallback };
}

function collectionBills(collection: Collection, minutes: number) {
  if (minutes < collection.minimum) return [];
  const { films, name, exact } = collection;
  if (exact || totalMinutes(films) <= minutes) return [program(films, exact ? "named" : "series", name)];
  const options = new Map<string, Bill>();
  const longestFirst = [...films].reverse();
  // Starting with each pair gives distinct programs without enumerating every subset.
  for (let i = 0; i < films.length; i++) {
    for (let j = i + 1; j < films.length; j++) {
      const picked = [films[i], films[j]];
      let remaining = minutes - totalMinutes(picked);
      if (remaining < 0) break;
      for (const film of longestFirst) {
        if (film !== films[i] && film !== films[j] && film.minutes <= remaining) {
          picked.push(film);
          remaining -= film.minutes;
        }
      }
      const key = picked.map(film => film.tmdb_id).sort((a,b) => a-b).join(",");
      if (!options.has(key)) options.set(key, program(picked, "series", name));
    }
  }
  return [...options.values()];
}

export const rotationLimit = 256;

function filteredBills(catalog: NightFilm[], f: Filters, random: () => number) {
  const films = matchingFilms(catalog, f).filter(film => film.minutes <= f.minutes);
  const terms = [...f.people.map(value => ({ facet: "people" as const, value })),
    ...f.keywords.map(value => ({ facet: "keywords" as const, value }))];
  const masks = films.map(film => terms.reduce((mask, {facet, value}, i) =>
    hasTerm(film, facet, value) ? mask | (BigInt(1) << BigInt(i)) : mask, BigInt(0)));
  const coverage = new Map<bigint, number>();
  type Bucket = { seen: number; picks: NightFilm[][] };
  const tiers = new Map<number, [Bucket, Bucket]>();
  function offer(i: number, j: number, k: number, mask: bigint) {
    let score = coverage.get(mask);
    if (score === undefined) {
      score = mask.toString(2).replace(/0/g, "").length;
      coverage.set(mask, score);
    }
    if (!tiers.has(score)) tiers.set(score, [{seen:0, picks:[]}, {seen:0, picks:[]}]);
    const bucket = tiers.get(score)![k < 0 ? 0 : 1];
    // Reservoir sampling keeps late matches as eligible as early ones.
    const slot = bucket.seen < rotationLimit ? bucket.seen : Math.floor(random() * (bucket.seen + 1));
    bucket.seen++;
    if (slot < rotationLimit) bucket.picks[slot] = k < 0 ? [films[i], films[j]] : [films[i], films[j], films[k]];
  }
  for (let i = 0; i < films.length; i++) {
    for (let j = i + 1; j < films.length; j++) {
      const minutes = films[i].minutes + films[j].minutes;
      if (minutes > f.minutes) break;
      const mask = masks[i] | masks[j];
      offer(i, j, -1, mask);
      for (let k = j + 1; k < films.length && minutes + films[k].minutes <= f.minutes; k++) {
        offer(i, j, k, mask | masks[k]);
      }
    }
  }
  if (!tiers.size) return films.map(film => ({
    ...program([film], "filter", ""), ...selectionReason([film], f), date: undefined,
  }));
  const named = completeTrilogies(films);
  const bills: Bill[] = [];
  for (const [, buckets] of [...tiers].sort(([a],[b]) => b - a)) {
    while (bills.length < rotationLimit && buckets.some(b => b.picks.length)) {
      for (const { picks } of buckets) {
        if (!picks.length || bills.length === rotationLimit) continue;
        const index = Math.floor(random() * picks.length);
        const picked = picks[index];
        picks[index] = picks[picks.length - 1];
        picks.pop();
        const match = selectionReason(picked, f);
        const trilogy = picked.length === 3 && named.find(set => picked.every(film => set.films.includes(film)));
        bills.push({ ...program(trilogy ? trilogy.films : picked, trilogy ? "named" : "filter", trilogy ? trilogy.name : match.reason), coverage: match.coverage });
      }
    }
  }
  return bills;
}

export function makeBills(catalog: NightFilm[], f: Filters, collection?: Collection, random = Math.random) {
  if (collection) return collectionBills(collection, f.minutes);
  if (f.people.length || f.keywords.length) return filteredBills(catalog, f, random);

  const bills = new Map<string, Bill>();
  for (const group of connections(catalog, f)) {
    // Broad connections fill a thin draw after the stronger links.
    if (group.priority === 4 && bills.size >= 6) continue;
    function choose(start: number, picked: NightFilm[], minutes: number) {
      if (picked.length >= 2 && (group.priority !== 0 || picked.length === 3)) {
        const key = picked.map(m => m.tmdb_id).sort((a,b) => a-b).join(",");
        if (!bills.has(key)) bills.set(key, program(picked, group.kind, group.reason, group.priority === 4));
      }
      if (picked.length === 3) return;
      for (let i = start; i < group.films.length; i++) {
        const film = group.films[i];
        if (minutes + film.minutes > f.minutes) break;
        choose(i + 1, [...picked, film], minutes + film.minutes);
      }
    }
    choose(0, [], 0);
  }
  if (bills.size) return [...bills.values()];
  return matchingFilms(catalog, f).filter(film => film.minutes <= f.minutes)
    .map((film): Bill => ({ kind: "filter", films: [film], reason: "Single feature", minutes: film.minutes, fallback: false }));
}

function groupsBy<T, K>(items: T[], keyOf: (item: T) => K) {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return [...groups.values()];
}

// Take one from each deck before returning to any of them.
function interleave(decks: Bill[][], random: () => number) {
  const order: Bill[] = [];
  for (let i = 0; decks.length; i++) {
    decks = decks.filter(deck => deck.length > i);
    if (decks.length === 1) return order.concat(decks[0].slice(i));
    const round = decks.map(deck => ({ bill: deck[i], key: weight(deck[i], random) }));
    round.sort((a,b) => b.key - a.key);
    for (const { bill } of round) order.push(bill);
  }
  return order;
}

function weight(bill: Bill, random: () => number) {
  let weight = bill.date ? 3 : 1;
  const [first, second] = bill.films;
  if (bill.kind === "series" && bill.reason !== "Studio Ghibli" && bill.films.length === 2 && first.year && second.year) {
    weight += 1 / (1 + Math.abs(second.year - first.year));
  }
  return random() ** (1 / weight);
}

function reasonOrder(kind: Bill[], random: () => number) {
  const reasons = groupsBy(kind, b => b.reason);
  const decks = reasons.map(reason => reason.map(bill => ({ bill, key: weight(bill, random) }))
    .sort((a,b) => b.key - a.key).map(row => row.bill));
  return interleave(decks, random);
}

export function drawOrder(bills: Bill[], random = Math.random) {
  const order: Bill[] = [];
  const longestFit = bills.reduce((max,b) => Math.max(max,b.minutes), 0);
  // When longer programs fit, give the first turns to nights within an hour of the fullest one.
  const preferLonger = bills.some(b => b.films.length >= 3);
  const tierOf = (b: Bill) => -4 * (b.coverage ?? 0) + Number(b.fallback) * 2 + Number(preferLonger && longestFit - b.minutes > 60);
  const tiers = groupsBy(bills, tierOf);
  for (const tier of tiers.sort((a,b) => tierOf(a[0]) - tierOf(b[0]))) {
    const sizes = groupsBy(tier, b => b.films.length);
    const decks = sizes.map(size => {
      const kinds = groupsBy(size, b => b.kind);
      return interleave(kinds.map(kind => reasonOrder(kind, random)), random);
    });
    if (random() < 0.5) decks.reverse();
    const longest = Math.max(0, ...decks.map(deck => deck.length));
    for (let i = 0; i < longest; i++) {
      for (const deck of decks) if (deck[i]) order.push(deck[i]);
    }
  }
  return order;
}

export function duration(n: number) {
  const h = Math.floor(n / 60), m = n % 60;
  return [h && h + "h", m && m + "m"].filter(Boolean).join(" ") || "0m";
}
