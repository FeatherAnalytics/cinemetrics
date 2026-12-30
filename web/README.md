# cinemetrics web

The [cinemetrics](../README.md) home page is a film diary with poster slices, viewing histories and directors. The cross-filtered dashboard lives at `/explore/`, stories at `/s/<id>/`, and the Lab at `/lab/`. On Home, “Plan a movie night” opens `/movie-night/` and “Discover films” opens the recommendations drawer at `/explore/#recommend`.

## How it works

- **Static export** (`output: "export"`), deployed to GitHub Pages under `/cinemetrics`.
  The dataset (`public/data/cinemetrics.json`) is imported at build time in a Server
  Component, so the full dashboard is prerendered with no client fetch.
- **State** lives in one React context (`src/lib/store.tsx`). Story paths (`/s/<id>/`) restore the story’s preset. Query parameters preserve filters on Explore and in Heart and Stats, plus the Stats deep dive. Old root filter links, `?story=` links and chart anchors still open Explore. Chart links add a `#chart-…` anchor. Manual brush selections are temporary, so copying a chart link asks before leaving one out.
- **Charts** are hand-rolled SVG components in `src/components/`, all driven by the same
  filtered watch history.
- **Stories** (`src/lib/stories.ts`) compute a finding from the data, set filters or a
  selection, and annotate the relevant charts.
- **Recommendations** load sparse embeddings from Cloudflare R2 on demand and rank
  candidates by the scores trained in `recommend/rank.py` (`src/lib/recommend.ts`).

## Commands

```bash
npm run dev    # dev server at localhost:3000
npm run build  # static export to out/
npm test       # vitest
npx eslint src
```

Run `make build` from the repository root to regenerate the dataset first.
