export const STRING_FILTERS = [
  "title", "director", "actor", "country", "language", "rated", "franchise", "genreTag", "keyword",
] as const;

export const explorerParams = new Set<string>([
  ...STRING_FILTERS, "votes", "genres", "watched", "released", "rewatch", "runtime", "rating", "story", "dive",
]);
