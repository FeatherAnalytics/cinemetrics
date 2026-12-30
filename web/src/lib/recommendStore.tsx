"use client";

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
  type Dispatch,
} from "react";
import type { Picks, RecommendationFilters } from "./recommend";

export type RecommendMode = "similar" | "recommend" | "genre-recommend";

export type RecommendState = {
  open: boolean;
  mode: RecommendMode;
  sourceTmdbId: number | null;
  genre: string | null;
  filters: RecommendationFilters;
  hideRated: boolean;
  picks: Picks;
};

const PICKS_KEY = "cinemetrics-recs-picks";

function readPicks(): Picks {
  try {
    const v = localStorage.getItem(PICKS_KEY);
    if (v === "deep-cuts" || v === "safe") return v;
  } catch { /* private browsing */ }
  return "balanced";
}

export const initialRecommendState: RecommendState = {
  open: false,
  mode: "recommend",
  sourceTmdbId: null,
  genre: null,
  filters: {},
  hideRated: true,
  picks: "balanced",
};

type Action =
  | { type: "OPEN_SIMILAR"; tmdbId: number }
  | { type: "OPEN_RECOMMEND" }
  | { type: "OPEN_GENRE_RECOMMEND"; genre: string }
  | { type: "CLOSE" }
  | { type: "SET_LANGUAGE"; language: "en" | "non-en" | undefined }
  | { type: "TOGGLE_HIDE_RATED" }
  | { type: "SET_PICKS"; picks: Picks };

export function recommendReducer(state: RecommendState, action: Action): RecommendState {
  switch (action.type) {
    case "OPEN_SIMILAR":
      return {
        ...state,
        open: true,
        mode: "similar",
        sourceTmdbId: action.tmdbId,
        genre: null,
      };
    case "OPEN_RECOMMEND":
      return {
        ...state,
        open: true,
        mode: "recommend",
        sourceTmdbId: null,
        genre: null,
      };
    case "OPEN_GENRE_RECOMMEND":
      return {
        ...state,
        open: true,
        mode: "genre-recommend",
        sourceTmdbId: null,
        genre: action.genre,
      };
    case "CLOSE":
      return { ...initialRecommendState };
    case "SET_LANGUAGE":
      return { ...state, filters: { ...state.filters, language: action.language } };
    case "TOGGLE_HIDE_RATED":
      return { ...state, hideRated: !state.hideRated };
    case "SET_PICKS":
      try { localStorage.setItem(PICKS_KEY, action.picks); } catch { /* private browsing */ }
      return { ...state, picks: action.picks };
    default:
      return state;
  }
}

type RecommendContextValue = {
  state: RecommendState;
  dispatch: Dispatch<Action>;
};

const RecommendCtx = createContext<RecommendContextValue | null>(null);

export function RecommendProvider({ children }: { children: ReactNode }) {
  const init = useMemo(() => ({ ...initialRecommendState, picks: readPicks() }), []);
  const [state, dispatch] = useReducer(recommendReducer, init);
  return (
    <RecommendCtx.Provider value={{ state, dispatch }}>
      {children}
    </RecommendCtx.Provider>
  );
}

export function useRecommend(): RecommendContextValue {
  const ctx = useContext(RecommendCtx);
  if (!ctx) throw new Error("useRecommend must be inside RecommendProvider");
  return ctx;
}
