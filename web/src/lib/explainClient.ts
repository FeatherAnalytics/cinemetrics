import { themes } from "./filmThemes";
import { sparseCosine, type FilterIndex, type Recommendation, type SparseVec } from "./recommend";
import type { Film, Watch } from "./types";

type Anchor = Pick<Film, "tmdb_id" | "title" | "genres" | "collection" | "actors" | "director" | "keywords">;

// These describe a broad genre or form even when the catalog also lists them as keywords.
const broadForms = new Set(["Martial arts", "Musicals", "Parodies"]);

const names = (value?: string | null) => value?.split(",").map(s => s.trim()).filter(Boolean) ?? [];

export function diaryConnections(
  recs: Pick<Recommendation, "tmdb_id" | "metadata">[],
  vectors: Record<number, SparseVec>,
  films: ReadonlyMap<number, Anchor>,
  watches: Pick<Watch, "tmdb_id" | "rating">[],
  index: FilterIndex | null,
): Record<number, string> {
  // The export lists watches chronologically. A later unrated watch supplies no new rating.
  const ratings = new Map<number, number>();
  for (const watch of watches) {
    if (watch.rating !== null) ratings.set(watch.tmdb_id, watch.rating);
  }
  const anchors = [...films.values()].filter(f => (ratings.get(f.tmdb_id) ?? 0) >= 80 && vectors[f.tmdb_id]);
  const results: Record<number, string> = {};
  for (const { tmdb_id: id, metadata } of recs) {
    if (!vectors[id]) continue;
    const directors = names(metadata.director);
    const actors = Object.entries(index?.actors ?? {}).filter(([, ids]) => ids.includes(id)).map(([name]) => name);
    const franchises = Object.entries(index?.franchises ?? {}).filter(([name, ids]) => name.endsWith(" Collection") && ids.includes(id)).map(([name]) => name);
    const subjects = themes.filter(([name, clauses]) => !broadForms.has(name) && clauses.every(aliases => aliases.some(k => index?.keywords[k]?.includes(id))));
    const genres = names(metadata.genres);
    let best: { priority: number; similarity: number; text: string } | undefined;
    for (const film of anchors) {
      if (film.tmdb_id === id) continue;
      const director = directors.find(name => names(film.director).includes(name));
      const similarity = sparseCosine(vectors[id], vectors[film.tmdb_id]);
      const credit = `${film.title} (I rated it ${ratings.get(film.tmdb_id)! / 20}★)`;
      let priority: number;
      let text: string;
      if (film.collection && franchises.includes(film.collection)) {
        priority = 3;
        text = `In the same series as ${credit}.`;
      } else if (director) {
        priority = 2;
        text = `${director} directed both this and ${credit}.`;
      } else {
        // Cast and subject alone are weak links across genres, especially between fiction and documentary.
        if (similarity < 0.65 || !genres.some(g => film.genres.includes(g)) ||
            genres.includes("Documentary") !== film.genres.includes("Documentary")) continue;
        const subject = subjects.find(([, clauses]) => clauses.every(aliases => aliases.some(k => film.keywords.includes(k))));
        const actor = actors.find(name => names(film.actors).includes(name));
        if (subject && genres.filter(g => film.genres.includes(g)).length >= 2) {
          priority = 1;
          text = `${subject[0]}, like ${credit}.`;
        } else if (actor) {
          priority = 0;
          text = `${actor} appears in both this and ${credit}.`;
        } else continue;
      }
      if (!best || priority > best.priority || (priority === best.priority && similarity > best.similarity)) {
        best = { priority, similarity, text };
      }
    }
    if (best) results[id] = best.text;
  }
  return results;
}
