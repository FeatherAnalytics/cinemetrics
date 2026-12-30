const STORY_META: Record<string, { title: string; description: string }> = {
  heart: { title: "Favs and likes", description: "My Letterboxd likes and the four films on my profile." },
  spooktober: { title: "Spooktober", description: "How my October horror viewing changed over time." },
  "hidden-gems": { title: "Hidden gems", description: "Films I rated highly with few IMDb votes." },
  runtime: { title: "Runtime", description: "How long the films I watch run, and whether length tracks with quality." },
  "getting-pickier": { title: "Pace and ratings", description: "How my ratings and viewing pace compare across years." },
  binges: { title: "Double features", description: "Days with two or more watches." },
  franchises: { title: "Franchise runs", description: "Multi-film arcs through shared universes." },
  stats: { title: "The shape of it", description: "Viewing pace, repeat watches and the distribution of my ratings." },
};

export function explorerMetadata(story: string | null) {
  const meta = story && STORY_META[story];
  return meta ? { title: meta.title + " — cinemetrics", description: meta.description, path: "s/" + story + "/" }
    : { title: "Explore · Cinemetrics", description: "Explore the film diary by genre, rating and watch date, follow a story or find a film recommendation.", path: "explore/" };
}
