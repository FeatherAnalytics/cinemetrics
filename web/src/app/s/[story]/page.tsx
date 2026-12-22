import type { Metadata } from "next";
import { ExplorerApp } from "@/components/ExplorerApp";
import type { Dataset } from "@/lib/types";
import dataset from "../../../../public/data/cinemetrics.json";
import { STORIES } from "@/lib/stories";

const STORY_META: Record<string, { title: string; description: string }> = {
  heart: { title: "Favs and likes", description: "My Letterboxd likes and the four films on my profile." },
  spooktober: { title: "Spooktober", description: "How my October horror viewing changed over time." },
  "hidden-gems": { title: "Hidden gems", description: "Films I rated highly with few IMDb votes." },
  runtime: { title: "Runtime", description: "How long the films I watch run, and whether length tracks with quality." },
  "getting-pickier": { title: "Pace and ratings", description: "How my ratings and viewing pace compare across years." },
  binges: { title: "Double features", description: "Days with two or more watches." },
  franchises: { title: "Franchise runs", description: "Multi-film arcs through shared universes." },
  stats: { title: "The shape of it", description: "Viewing pace, repeat watches and the distribution of my ratings." },
  watchlist: { title: "Watchlist", description: "Films on my watchlist by genre, release year and origin." },
};

export function generateStaticParams() {
  return STORIES.map((s) => ({ story: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ story: string }> }): Promise<Metadata> {
  const { story } = await params;
  const meta = STORY_META[story] ?? { title: "cinemetrics", description: "" };
  return {
    title: `${meta.title} — cinemetrics`,
    description: meta.description,
    openGraph: {
      title: `${meta.title} — cinemetrics`,
      description: meta.description,
      images: [{ url: `s/${story}/og.png`, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${meta.title} — cinemetrics`,
      description: meta.description,
      images: [{ url: `s/${story}/og.png` }],
    },
  };
}

export default async function StoryPage({ params }: { params: Promise<{ story: string }> }) {
  const { story } = await params;
  return <ExplorerApp data={dataset as unknown as Dataset} initialStory={story} />;
}
