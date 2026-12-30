import { expect, it } from "vitest";
import { diaryConnections } from "../explainClient";
import type { CandidateMetadata } from "../recommend";

const metadata: CandidateMetadata = {
  title: "Candidate", year: null, genres: "Horror, Mystery", runtime: null, rated: "",
  language: "", production_countries: "", metascore: null, rt_rating: null, imdb_rating: null, imdb_id: "", poster: null,
};
const film = { tmdb_id: 1, title: "Neighbor", genres: ["Mystery", "Horror"], keywords: ["folk horror"],
  actors: null, collection: null, director: null };
const vectors = { 1: { idx: [1], val: [1] }, 2: { idx: [1, 2], val: [0.8, 0.6] }, 3: { idx: [1], val: [1] } };
const index = { actors: {}, franchises: {}, keywords: { "folk horror": [3], anxious: [3] } };
const recs = [{ tmdb_id: 3, metadata }];
const films = new Map([[1, film], [2, { ...film, tmdb_id: 2, title: "Higher rated" }]]);
const watches = [{ tmdb_id: 1, rating: 80 }, { tmdb_id: 2, rating: 100 }];

it("names the closer of two well-rated films with the same subject and reports its actual rating", () => {
  expect(diaryConnections(recs, vectors, films, watches, index)[3]).toBe("Folk horror, like Neighbor (I rated it 4★).");
  expect(diaryConnections(recs, vectors, films, [...watches, { tmdb_id: 1, rating: 70 }], index)[3]).toContain("Higher rated");
});

it("omits fragments, moods, cross-genre coincidences, distant neighbors and the film itself", () => {
  const both = new Map([[1, { ...film, keywords: ["and", "anxious", "folk horror"] }]]);
  expect(diaryConnections(recs, vectors, both, watches, { ...index, keywords: { and: [3], anxious: [3] } })).toEqual({});
  expect(diaryConnections([{ tmdb_id: 3, metadata: { ...metadata, genres: "Documentary, Horror, Mystery" } }], vectors, both, watches, index)).toEqual({});
  expect(diaryConnections(recs, { ...vectors, 3: { idx: [9], val: [1] } }, both, watches, index)).toEqual({});
  expect(diaryConnections([{ tmdb_id: 1, metadata }], vectors, both, watches, { ...index, keywords: { "folk horror": [1] } })).toEqual({});
});

it("can credit a co-director even if the optional name index fails", () => {
  expect(diaryConnections([{ tmdb_id: 3, metadata: { ...metadata, director: "A, B" } }], vectors,
    new Map([[1, { ...film, director: "B, C" }]]), watches, null)[3]).toContain("B directed both");
});
