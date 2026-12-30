"use client";

import { explorerParams } from "./explorerParams";
import {
  createContext,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { encodeUrlState, parseUrlState } from "./urlState";
import type { Dataset, EnrichedWatch, Film, WatchlistFilm } from "./types";
import { canonicalGenre, primaryGenre, type GenreKey } from "./palette";
import { countryName } from "./countries";
import { languageName } from "./languages";
import { watchKey } from "./brush";
import { filmHearts } from "./likedChart";
import {
  STORIES,
  chartSetFor,
  computeStoryHeadlines,
  type StoryResult,
  type ChartId,
} from "./stories";

function yearFrac(d: Date): number {
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  return (d.getTime() - start) / (end - start);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export type TextField = "title" | "director" | "actor";

/** Pure filtering logic, extracted for testability. */
export function filterWatches(
  all: EnrichedWatch[],
  filters: Filters,
): EnrichedWatch[] {
  return all.filter((w) => {
    const f = w.film;
    if (filters.genres.size > 0 && !filters.genres.has(primaryGenre(f))) return false;
    if (filters.yearRange) {
      const y = w.d.getUTCFullYear();
      if (y < filters.yearRange[0] || y > filters.yearRange[1]) return false;
    }
    if (filters.releaseYearRange) {
      const y = f?.year;
      if (y == null || y < filters.releaseYearRange[0] || y > filters.releaseYearRange[1])
        return false;
    }
    if (filters.rewatch === "first" && w.rewatch) return false;
    if (filters.rewatch === "rewatch" && !w.rewatch) return false;
    if (filters.title && !(f?.title ?? "").toLowerCase().includes(filters.title.toLowerCase()))
      return false;
    if (
      filters.director &&
      !(f?.director ?? "").toLowerCase().includes(filters.director.toLowerCase())
    )
      return false;
    if (filters.actor && !(f?.actors ?? "").toLowerCase().includes(filters.actor.toLowerCase()))
      return false;
    if (filters.country && !(f?.production_countries ?? []).includes(filters.country))
      return false;
    if (filters.language && f?.language !== filters.language) return false;
    if (filters.rated && f?.rated !== filters.rated) return false;
    if (filters.franchise && f?.collection !== filters.franchise) return false;
    if (filters.runtimeRange) {
      const rt = f?.runtime;
      if (rt == null || rt < filters.runtimeRange[0] || rt > filters.runtimeRange[1])
        return false;
    }
    if (filters.ratingRange) {
      const r = w.rating;
      if (r == null || r < filters.ratingRange[0] || r > filters.ratingRange[1]) return false;
    }
    if (filters.votesRange) {
      const v = f?.imdb_votes;
      if (v == null || v < filters.votesRange[0] || v > filters.votesRange[1]) return false;
    }
    if (
      filters.genreTag &&
      !(f?.genres ?? []).map(canonicalGenre).includes(canonicalGenre(filters.genreTag))
    )
      return false;
    if (filters.keyword && !(f?.keywords ?? []).includes(filters.keyword)) return false;
    if (filters.selection && !filters.selection.has(watchKey(w))) return false;
    return true;
  });
}

export function getStoryById(id: string) {
  return STORIES.find((s) => s.id === id);
}

export type Filters = {
  genres: Set<GenreKey>; // empty = all genres
  yearRange: [number, number] | null; // watch-year inclusive range
  releaseYearRange: [number, number] | null; // film release-year inclusive range
  rewatch: "all" | "first" | "rewatch";
  title: string; // substring match on film title ("" = all)
  director: string; // substring match on director ("" = all)
  actor: string; // substring match on actors ("" = all)
  country: string | null; // production-country ISO code, set by the globe (null = all)
  language: string | null; // TMDB original_language ISO 639-1 code (null = all)
  rated: string | null; // MPAA content rating (null = all)
  franchise: string | null; // collection/franchise name (null = all)
  runtimeRange: [number, number] | null; // film runtime in minutes, inclusive
  ratingRange: [number, number] | null; // my rating 0-100, inclusive (drops unrated)
  /**
   * IMDb vote count, inclusive. How many people logged an opinion, which is the
   * closest thing here to "how obscure is this" — the Hidden Gems story cuts at
   * 10k on the same field.
   *
   * Drops films with no vote count while active, like every other range filter.
   */
  votesRange: [number, number] | null;
  // Shared links can filter by any tag, even a secondary genre.
  genreTag: string | null;
  /** A single TMDB keyword, matched against the film's keyword list. */
  keyword: string | null;
  selection: Set<string> | null; // brushed watch keys (null = no brush active)
};

const EMPTY_FILTERS: Filters = {
  genres: new Set(),
  yearRange: null,
  releaseYearRange: null,
  rewatch: "all",
  title: "",
  director: "",
  actor: "",
  country: null,
  language: null,
  rated: null,
  franchise: null,
  runtimeRange: null,
  ratingRange: null,
  votesRange: null,
  genreTag: null,
  keyword: null,
  selection: null,
};

// MPAA ratings in seniority order; anything else (TV ratings, "Not Rated")
// sorts after these, alphabetically.
const RATED_ORDER = ["G", "PG", "PG-13", "R", "NC-17"];

function sortRated(a: string, b: string): number {
  const ia = RATED_ORDER.indexOf(a);
  const ib = RATED_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

type ExplorerValue = {
  films: Film[];
  byId: Map<number, Film>;
  all: EnrichedWatch[];
  filtered: EnrichedWatch[];
  /** Every film on the watchlist, unfiltered. */
  watchlist: WatchlistFilm[];
  yearBounds: [number, number];
  releaseYearBounds: [number, number];
  runtimeBounds: [number, number];
  /** IMDb vote-count bounds across watched films, for the rail's slider. */
  votesBounds: [number, number];
  titleOptions: string[];
  directorOptions: string[];
  actorOptions: string[];
  countryOptions: { iso: string; name: string }[];
  languageOptions: { code: string; name: string }[];
  ratedOptions: string[];
  franchiseOptions: string[];
  filters: Filters;
  selectedId: number | null; // tmdb_id of film clicked in a chart, highlighted everywhere
  activeStory: string | null;
  viewUrl: () => URL;
  diveOpen: boolean;
  setDiveOpen: (open: boolean) => void;
  storyResult: StoryResult | null;
  storyFocus: { primary: ChartId; emphasize: ChartId[]; dim: ChartId[] } | null;
  storyHeadlines: ReturnType<typeof computeStoryHeadlines>;
  /**
   * Whether the favorites story is running, and with it the heart vocabulary.
   *
   * Read by the narrative charts, which REPLACE their own encoding while it is on:
   * genre on the swim lane, my rating on the barcode, the residual mirror on the
   * country and keyword bars. Derived here rather than passed down, because eight
   * charts threading one boolean through their callers is eight chances to forget.
   */
  heartLens: boolean;
  setStory: (id: string | null) => void;
  rollingDimension: string | null;
  toggleGenre: (g: GenreKey) => void;
  setYearRange: (r: [number, number]) => void;
  setReleaseYearRange: (r: [number, number]) => void;
  setRuntimeRange: (r: [number, number]) => void;
  setRatingRange: (r: [number, number]) => void;
  setVotesRange: (r: [number, number]) => void;
  setRewatch: (r: Filters["rewatch"]) => void;
  setText: (field: TextField, value: string) => void;
  setCountry: (iso: string | null) => void;
  setLanguage: (code: string | null) => void;
  setRated: (rated: string | null) => void;
  setFranchise: (name: string | null) => void;
  setSelected: (id: number | null) => void;
  setSelection: (keys: Set<string> | null) => void;
  reset: () => void;
};

const Ctx = createContext<ExplorerValue | null>(null);

function voteBounds(films: Film[]): [number, number] {
  const votes = films.map((f) => f.imdb_votes).filter((v): v is number => v != null && v > 0);
  return votes.length ? [Math.min(...votes), Math.max(...votes)] : [1, 1_000_000];
}

export function ExplorerProvider({
  data,
  children,
  initialStory,
  navigatePage,
}: {
  data: Dataset;
  children: ReactNode;
  initialStory?: string;
  navigatePage: (path: string, push: boolean) => void;
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeStory, setActiveStory] = useState<string | null>(initialStory ?? null);
  const [storyResult, setStoryResult] = useState<StoryResult | null>(null);

  const derived = useMemo(() => {
    const byId = new Map(data.films.map((f) => [f.tmdb_id, f]));
    // Built from every watch, before any filter exists. The heart is a property
    // of the film, so which rows happen to be in view cannot change whether it is
    // known. See the note on `filmHearts`.
    const hearts = filmHearts(data.watches);
    const all: EnrichedWatch[] = data.watches.map((w) => {
      const d = new Date(w.date + "T00:00:00Z");
      return {
        ...w,
        film: byId.get(w.tmdb_id),
        d,
        yearFrac: yearFrac(d),
        heart: w.liked ?? hearts.get(w.tmdb_id) ?? null,
      };
    });
    const watchYears = all.map((w) => w.d.getUTCFullYear());
    const releaseYears = data.films.map((f) => f.year).filter((y): y is number => y != null);
    const runtimes = data.films.map((f) => f.runtime).filter((r): r is number => r != null);
    // Rounded out to 5-minute marks so the slider ends land on clean values.
    const runtimeBounds: [number, number] = runtimes.length
      ? [Math.floor(Math.min(...runtimes) / 5) * 5, Math.ceil(Math.max(...runtimes) / 5) * 5]
      : [0, 300];
    // Vote counts span five orders of magnitude, so the rail slides in log space
    // rather than linear; the bounds here are the raw counts it maps between.
    const votesBounds = voteBounds(data.films);

    // Autocomplete option lists (director/actors are comma-separated -> split).
    const directorOptions = uniqueSorted(
      data.films.flatMap((f) => (f.director ?? "").split(",")),
    );
    const actorOptions = uniqueSorted(data.films.flatMap((f) => (f.actors ?? "").split(",")));
    const isos = [...new Set(data.films.flatMap((f) => f.production_countries ?? []))];
    const countryOptions = isos
      .map((iso) => ({ iso, name: countryName(iso) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const languageOptions = [
      ...new Set(data.films.map((f) => f.language).filter((l): l is string => !!l)),
    ]
      .map((code) => ({ code, name: languageName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const ratedOptions = [
      ...new Set(data.films.map((f) => f.rated).filter((r): r is string => !!r)),
    ].sort(sortRated);
    const franchiseOptions = [
      ...new Set(data.films.map((f) => f.collection).filter((c): c is string => !!c)),
    ].sort((a, b) => a.localeCompare(b));

    return {
      films: data.films,
      byId,
      all,
      watchlist: data.watchlist ?? [],
      yearBounds: [Math.min(...watchYears), Math.max(...watchYears)] as [number, number],
      releaseYearBounds: [Math.min(...releaseYears), Math.max(...releaseYears)] as [number, number],
      runtimeBounds,
      votesBounds,
      titleOptions: uniqueSorted(data.films.map((f) => f.title)),
      directorOptions,
      actorOptions,
      countryOptions,
      languageOptions,
      ratedOptions,
      franchiseOptions,
    };
  }, [data]);

  const { all } = derived;

  // Filtering runs against a deferred copy of the filters so fast interactions
  // (typing in a search box) update the input immediately and let the chart
  // re-render happen at background priority.
  const deferredFilters = useDeferredValue(filters);
  const filtered = useMemo(
    () => filterWatches(all, deferredFilters),
    [all, deferredFilters],
  );

  // Story headlines are computed once from the full dataset — they are stable
  // invitations, not filtered views.
  const storyHeadlines = useMemo(
    () => computeStoryHeadlines(derived.films, derived.all),
    [derived.films, derived.all],
  );

  const [diveOpen, setDiveOpen] = useState(false);
  const pushNeeded = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const editing = useRef<keyof Filters | null>(null);

  const applyStory = useCallback((id: string | null, extra: Partial<Filters> = {}, dive = false) => {
    const story = id ? getStoryById(id) : null;
    const result = story?.compute(derived.films, derived.all);
    setActiveStory(story?.id ?? null);
    setStoryResult(result ?? null);
    setFilters({ ...EMPTY_FILTERS, ...result?.filters, ...extra, selection: result?.selection ?? null });
    setSelectedId(null);
    setDiveOpen(id === "stats" && dive);
    editing.current = null;
  }, [derived]);

  useEffect(() => {
    function restore(event?: PopStateEvent) {
      pending.current = null;
      // After a reload, Next can have a different static page behind the same story URL.
      const page = event?.state?.explorerPage;
      if (page !== undefined && page !== (initialStory ?? "explore")) {
        window.location.reload();
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const pathStory = window.location.pathname.match(/\/s\/([^/]+)\/?$/)?.[1];
      if (event && !pathStory && !/\/explore\/?$/.test(window.location.pathname)) return;
      const { story, filters } = parseUrlState(params, derived, pathStory);
      const { films } = derived;
      const { language, country, keyword, genreTag, rated, franchise } = filters;
      if (language && !films.some((f) => f.language === language)) delete filters.language;
      if (country && !films.some((f) => f.production_countries.includes(country))) delete filters.country;
      if (keyword && !films.some((f) => f.keywords.includes(keyword))) delete filters.keyword;
      if (genreTag && !films.some((f) => f.genres.map(canonicalGenre).includes(canonicalGenre(genreTag)))) {
        delete filters.genreTag;
      }
      if (rated && !derived.ratedOptions.includes(rated)) delete filters.rated;
      if (franchise && !derived.franchiseOptions.includes(franchise)) delete filters.franchise;
      pushNeeded.current = false;
      applyStory(story, filters, params.get("dive") === "1");
    }
    const endDrag = () => { editing.current = null; };
    restore();
    window.addEventListener("popstate", restore);
    window.addEventListener("pointerup", endDrag);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("pointerup", endDrag);
    };
  }, [applyStory, derived, initialStory]);

  const viewUrl = useCallback(() => {
    const url = new URL(window.location.href);
    const base = url.pathname.replace(/\/(?:explore|s\/[^/]+)\/?$/, "").replace(/\/?$/, "/");
    url.pathname = activeStory ? `${base}s/${activeStory}/` : `${base}explore/`;
    const extra = [...url.searchParams].filter(([key]) => !explorerParams.has(key));
    url.search = encodeUrlState(filters, activeStory, derived);
    for (const [key, value] of extra) url.searchParams.append(key, value);
    if (activeStory === "stats" && diveOpen) url.searchParams.set("dive", "1");
    return url;
  }, [filters, activeStory, derived, diveOpen]);

  useEffect(() => {
    // Only the prerender uses the shared defaults. Even a reset creates fresh filters.
    if (filters === EMPTY_FILTERS) return;
    const url = viewUrl();
    const push = pushNeeded.current;
    pushNeeded.current = false;
    if (push) url.hash = "";
    if (url.href === window.location.href) return;
    const write = () => {
      pending.current = null;
      if (window.location.pathname !== url.pathname) {
        const path = activeStory ? `/s/${activeStory}/` : "/explore/";
        navigatePage(path + url.search + url.hash, push);
        return;
      }
      const state = { explorerPage: initialStory ?? "explore" };
      try {
        if (push) window.history.pushState(state, "", url);
        else window.history.replaceState(state, "", url);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
        console.warn("The browser blocked a history update.", error);
      }
    };
    // Push once for Back, then stay below browser history limits while editing.
    if (push || !editing.current) return write();
    pending.current = write;
    const timer = window.setTimeout(() => pending.current?.(), 250);
    return () => {
      window.clearTimeout(timer);
      pending.current = null;
    };
  }, [filters, viewUrl, initialStory, activeStory, navigatePage]);

  const beginEdit = (field?: keyof Filters) => {
    pushNeeded.current = !field || editing.current !== field;
    // Finish the previous entry before pushing another one.
    if (pushNeeded.current) pending.current?.();
    editing.current = field ?? null;
  };

  const setStory = (id: string | null) => {
    beginEdit();
    applyStory(id);
  };

  const story = activeStory ? getStoryById(activeStory) : null;
  // Heart and Stats follow the filters. Narrative stories keep their original selection.
  const activeResult = useMemo(
    () => story?.recomputeOnFilter ? story.compute(derived.films, filtered) : storyResult,
    [story, storyResult, derived.films, filtered],
  );

  /**
   * Filtering by hand normally drops out of the active story, because for the
   * narrative stories the filters ARE the story: leaving the chip lit while the
   * reader filters elsewhere would claim a finding the charts no longer show.
   *
   * A story can opt out with `dismissOnFilter: false`. The stats story does,
   * because it sets no filters and instead swaps the chart SET: dismissing it on
   * filter pulled all eight charts off the page mid-click, taking the chart the
   * reader had just clicked with them.
   *
   * `reset` deliberately does NOT go through here. That is the explicit "clear
   * everything" action and it should clear the story too.
   */
  const exitStoryOnFilter = (field?: keyof Filters) => {
    beginEdit(field);
    if (story?.dismissOnFilter === false) return;
    setActiveStory(null);
    setStoryResult(null);
  };

  const setRange = (
    field: "yearRange" | "releaseYearRange" | "runtimeRange" | "ratingRange" | "votesRange",
    range: [number, number],
    [lo, hi]: [number, number],
  ) => {
    exitStoryOnFilter(field);
    setFilters((f) => ({ ...f, [field]: range[0] === lo && range[1] === hi ? null : range }));
  };

  // The context value is memoized so consumers only re-render when state that
  // feeds them actually changes, not on every provider render.
  const value: ExplorerValue = useMemo(
    () => ({
      ...derived,
      filtered,
      filters,
      selectedId,
      toggleGenre: (g) => {
        exitStoryOnFilter();
        setFilters((f) => {
          const genres = new Set(f.genres);
          if (genres.has(g)) genres.delete(g);
          else genres.add(g);
          return { ...f, genres };
        });
      },
      setYearRange: (r) => setRange("yearRange", r, derived.yearBounds),
      setReleaseYearRange: (r) => setRange("releaseYearRange", r, derived.releaseYearBounds),
      setRuntimeRange: (r) => setRange("runtimeRange", r, derived.runtimeBounds),
      setRatingRange: (r) => setRange("ratingRange", r, [0, 100]),
      setVotesRange: (r) => setRange("votesRange", r, derived.votesBounds),
      setRewatch: (r) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, rewatch: r }));
      },
      setText: (field, value) => {
        exitStoryOnFilter(field);
        setFilters((f) => ({ ...f, [field]: value }));
      },
      setCountry: (iso) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, country: f.country === iso ? null : iso }));
      },
      setLanguage: (code) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, language: f.language === code ? null : code }));
      },
      setRated: (rated) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, rated: f.rated === rated ? null : rated }));
      },
      setFranchise: (name) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, franchise: f.franchise === name ? null : name }));
      },
      setSelected: (id) => setSelectedId((cur) => (cur === id ? null : id)),
      setSelection: (keys) => {
        exitStoryOnFilter();
        setFilters((f) => ({ ...f, selection: keys && keys.size > 0 ? keys : null }));
      },
      reset: () => setStory(null),
      viewUrl,
      diveOpen,
      setDiveOpen: (open) => {
        if (open === diveOpen) return;
        beginEdit();
        setDiveOpen(open);
      },
      activeStory,
      storyResult: activeResult,
      storyFocus: story?.focus ?? null,
      storyHeadlines,
      heartLens: chartSetFor(activeStory) === "heart",
      setStory,
      rollingDimension: activeResult?.rollingDimension ?? null,
    }),
    // The edit handlers are recreated each render, but their inputs are listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, filtered, filters, selectedId, activeStory, story, activeResult, storyHeadlines, diveOpen, viewUrl],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useExplorer(): ExplorerValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useExplorer must be used within ExplorerProvider");
  return v;
}
