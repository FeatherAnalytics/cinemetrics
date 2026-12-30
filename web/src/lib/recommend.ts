export type CandidateMetadata = {
  title: string;
  year: number | null;
  genres: string;
  keywords?: string;
  director?: string;
  actors?: string;
  runtime: number | null;
  rated: string;
  language: string;
  production_countries: string;
  metascore: number | null;
  rt_rating: number | null;
  imdb_rating: number | null;
  imdb_votes?: number | null;
  /** My predicted rating. Computed by recommend/rank.py; absent from older files. */
  quality?: number;
  /** Predicted rating adjusted for how much the film resembles what I choose to watch. */
  match?: number;
  imdb_id: string;
  /** TMDB image path, e.g. "/abc123.jpg". Null where TMDB serves no art. */
  poster: string | null;
};

/**
 * Sparse embedding: parallel arrays of dimension indices and their values.
 * Vectors are L2-normalized at export time, so cosine between two of them is
 * just the dot product over shared indices.
 */
export type SparseVec = { idx: number[]; val: number[] };

export type EmbeddingData = {
  dims: number;
  vectors: Record<number, SparseVec>;
  metadata: Record<number, CandidateMetadata>;
  featureNames?: string[];
};

// Wire format for embeddings-v2.json: each vector is an [indices, values] pair.
type EmbeddingFileV2 = {
  dims: number;
  vectors: Record<number, [number[], number[]]>;
  metadata: Record<number, CandidateMetadata>;
};

export type Recommendation = {
  tmdb_id: number;
  score: number;
  cosineScore: number;
  metadata: CandidateMetadata;
};

export type RecommendationFilters = {
  language?: "en" | "non-en";
  runtimeRange?: [number, number];
  genre?: string;
};

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/** Cosine between two sparse vectors (two-pointer walk over sorted indices). */
export function sparseCosine(a: SparseVec, b: SparseVec): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of a.val) normA += v * v;
  for (const v of b.val) normB += v * v;
  let i = 0;
  let j = 0;
  while (i < a.idx.length && j < b.idx.length) {
    if (a.idx[i] === b.idx[j]) {
      dot += a.val[i] * b.val[j];
      i++;
      j++;
    } else if (a.idx[i] < b.idx[j]) {
      i++;
    } else {
      j++;
    }
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function topNSimilar(
  sourceTmdbId: number,
  data: EmbeddingData,
  n: number,
  excludeIds: Set<number>,
): Recommendation[] {
  const sourceVec = data.vectors[sourceTmdbId];
  if (!sourceVec) return [];

  const scored: Recommendation[] = [];
  for (const [idStr, vec] of Object.entries(data.vectors)) {
    const id = Number(idStr);
    if (excludeIds.has(id)) continue;
    const meta = data.metadata[id];
    if (!meta) continue;
    const cos = sparseCosine(sourceVec, vec);
    scored.push({
      tmdb_id: id,
      score: cos,
      cosineScore: cos,
      metadata: meta,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n);
}

// Ratings above this pull the taste vector toward a film's embedding; ratings
// below push it away. Sits under the rating median (70) so mildly-liked films
// still contribute positive signal.
const NEUTRAL_RATING = 60;

/**
 * Rating-weighted mean of the embeddings of films the user has rated: the
 * direction in embedding space their taste points. Returns null when no rated
 * film has an embedding (callers fall back to unweighted sampling).
 */
export function tasteVector(
  data: Pick<EmbeddingData, "dims" | "vectors">,
  watches: { tmdb_id: number; rating: number | null }[],
): number[] | null {
  // Average rating per film so a much-rewatched favorite counts once.
  const sums = new Map<number, { total: number; n: number }>();
  for (const w of watches) {
    if (w.rating == null || !data.vectors[w.tmdb_id]) continue;
    const cur = sums.get(w.tmdb_id) ?? { total: 0, n: 0 };
    cur.total += w.rating;
    cur.n += 1;
    sums.set(w.tmdb_id, cur);
  }
  if (sums.size === 0) return null;

  const taste = new Array<number>(data.dims).fill(0);
  for (const [id, { total, n }] of sums) {
    const weight = (total / n - NEUTRAL_RATING) / (100 - NEUTRAL_RATING);
    const vec = data.vectors[id];
    for (let i = 0; i < vec.idx.length; i++) taste[vec.idx[i]] += weight * vec.val[i];
  }
  return taste.some((v) => v !== 0) ? taste : null;
}

export type Picks = "deep-cuts" | "balanced" | "safe";

const DEEP_CUT_MAX_VOTES = 10_000;

/** Score every candidate not in excludeIds with the ranking computed at training time. */
export function scoreCandidates(
  data: Pick<EmbeddingData, "metadata">,
  excludeIds: Set<number>,
  picks: Picks,
): Recommendation[] {
  const scored: Recommendation[] = [];
  for (const [idStr, metadata] of Object.entries(data.metadata)) {
    const tmdb_id = Number(idStr);
    if (excludeIds.has(tmdb_id)) continue;
    if (picks === "deep-cuts" && (metadata.imdb_votes ?? 0) >= DEEP_CUT_MAX_VOTES) continue;
    const trained = picks === "safe" ? metadata.quality : metadata.match;
    const score = trained ?? metadata.metascore ?? 0;
    scored.push({ tmdb_id, score, cosineScore: 0, metadata });
  }
  return scored;
}

export function filterRecommendations(
  recs: Recommendation[],
  filters: RecommendationFilters,
): Recommendation[] {
  return recs.filter((r) => {
    if (filters.language === "en" && r.metadata.language !== "en") return false;
    if (filters.language === "non-en" && r.metadata.language === "en") return false;
    if (filters.runtimeRange) {
      const rt = r.metadata.runtime;
      if (rt == null) return false;
      if (rt < filters.runtimeRange[0] || rt > filters.runtimeRange[1]) return false;
    }
    if (filters.genre) {
      const genres = r.metadata.genres.split(", ").map((g) => g.trim());
      if (!genres.includes(filters.genre)) return false;
    }
    return true;
  });
}

/** Decode the wire format's [indices, values] pairs into SparseVec objects. */
export function decodeEmbeddings(file: EmbeddingFileV2): EmbeddingData {
  const vectors: Record<number, SparseVec> = {};
  for (const [id, [idx, val]] of Object.entries(file.vectors)) {
    vectors[Number(id)] = { idx, val };
  }
  return { dims: file.dims, vectors, metadata: file.metadata };
}

/** Parse the v3 binary format: per film uint32 tmdb_id, uint16 nnz, nnz×uint16 indices, nnz×float16 values. */
export function parseV3Binary(buf: ArrayBuffer): Record<number, SparseVec> {
  const view = new DataView(buf);
  const vectors: Record<number, SparseVec> = {};
  let offset = 0;
  while (offset < buf.byteLength) {
    const tmdbId = view.getUint32(offset, true);
    const nnz = view.getUint16(offset + 4, true);
    offset += 6;
    const idx: number[] = new Array(nnz);
    for (let i = 0; i < nnz; i++) {
      idx[i] = view.getUint16(offset, true);
      offset += 2;
    }
    const f16 = new Uint16Array(buf, offset, nnz);
    const val: number[] = new Array(nnz);
    for (let i = 0; i < nnz; i++) {
      val[i] = float16ToNumber(f16[i]);
    }
    offset += nnz * 2;
    vectors[tmdbId] = { idx, val };
  }
  return vectors;
}

function float16ToNumber(h: number): number {
  const sign = (h >> 15) & 1;
  const exp = (h >> 10) & 0x1f;
  const frac = h & 0x3ff;
  if (exp === 0) {
    return (sign ? -1 : 1) * 2 ** -14 * (frac / 1024);
  }
  if (exp === 0x1f) {
    return frac ? NaN : (sign ? -Infinity : Infinity);
  }
  return (sign ? -1 : 1) * 2 ** (exp - 15) * (1 + frac / 1024);
}

/** Candidate ids by name, for the names that appear in films I have watched. */
export type FilterIndex = Record<"actors" | "keywords" | "franchises", Record<string, number[]>>;

export type NameFilters = { actor: string; keyword: string | null; franchise: string | null };

/** Candidates carrying every name asked for. Actor matches part of a name, as the dashboard does. */
export function matchNames(index: FilterIndex, names: NameFilters): Set<number> {
  const wanted: number[][] = [];
  if (names.actor) {
    const part = names.actor.toLowerCase();
    wanted.push(
      Object.entries(index.actors)
        .filter(([name]) => name.toLowerCase().includes(part))
        .flatMap(([, ids]) => ids),
    );
  }
  if (names.keyword) wanted.push(index.keywords[names.keyword] ?? []);
  if (names.franchise) wanted.push(index.franchises[names.franchise] ?? []);
  return wanted.map((ids) => new Set(ids)).reduce((a, b) => new Set([...a].filter((id) => b.has(id))));
}

/** The n films in the pool most like the given ones, which count in proportion to their rating. */
export function mostLike(
  liked: { tmdb_id: number; rating: number }[],
  data: Pick<EmbeddingData, "dims" | "vectors">,
  pool: Recommendation[],
  n: number,
): Recommendation[] {
  const center = new Array<number>(data.dims).fill(0);
  for (const { tmdb_id, rating } of liked) {
    const vec = data.vectors[tmdb_id];
    vec?.idx.forEach((dim, i) => { center[dim] += rating * vec.val[i]; });
  }
  // Vectors are unit length, so the dot product alone gives the cosine order.
  const closeness = (r: Recommendation) => {
    const vec = data.vectors[r.tmdb_id];
    return vec ? vec.idx.reduce((sum, dim, i) => sum + center[dim] * vec.val[i], 0) : 0;
  };
  return pool
    .map((r) => ({ r, close: closeness(r) }))
    .filter(({ close }) => close > 0)
    .sort((a, b) => b.close - a.close)
    .slice(0, n)
    .map(({ r }) => r);
}

let _filterIndex: FilterIndex | null = null;

/** Null when the file cannot be loaded, which is not the same as a name with no films. */
export async function loadFilterIndex(r2Url: string, version: string): Promise<FilterIndex | null> {
  if (_filterIndex) return _filterIndex;
  try {
    const res = await fetch(`${r2Url}/filters-v1.json?v=${encodeURIComponent(version)}`, {
      cache: "no-cache",
    });
    if (res.ok) _filterIndex = (await res.json()) as FilterIndex;
  } catch { /* R2 errors arrive without CORS headers, so fetch rejects */ }
  return _filterIndex;
}

let _cache: { data: EmbeddingData } | null = null;

export async function loadEmbeddings(
  r2Url: string,
  version: string,
): Promise<{ data: EmbeddingData }> {
  if (_cache) return _cache;
  const v = encodeURIComponent(version);
  // A page deploy can go live before its files reach R2. Revalidating stops the
  // browser from keeping the old files under the new version for a day.
  const revalidate: RequestInit = { cache: "no-cache" };
  const [binRes, metaRes, featRes] = await Promise.all([
    fetch(`${r2Url}/embeddings-v3.bin?v=${v}`, revalidate),
    fetch(`${r2Url}/metadata-v3.json?v=${v}`, revalidate),
    fetch(`${r2Url}/features-v3.json?v=${v}`, revalidate),
  ]);
  if (!binRes.ok || !metaRes.ok || !featRes.ok) throw new Error("Failed to load embeddings");
  const [buf, meta, feat] = await Promise.all([
    binRes.arrayBuffer(),
    metaRes.json() as Promise<Record<number, CandidateMetadata>>,
    featRes.json() as Promise<{ dims: number; names: string[] }>,
  ]);
  const vectors = parseV3Binary(buf);
  const data: EmbeddingData = {
    dims: feat.dims,
    vectors,
    metadata: meta,
    featureNames: feat.names,
  };
  _cache = { data };
  return _cache;
}
