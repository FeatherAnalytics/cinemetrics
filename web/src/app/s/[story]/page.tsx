import type { Metadata } from "next";
import { ExplorerApp } from "@/components/ExplorerApp";
import type { Dataset } from "@/lib/types";
import dataset from "../../../../public/data/cinemetrics.json";
import { pageMetadata } from "@/lib/pageMetadata";
import { explorerMetadata } from "@/lib/explorerMetadata";
import { STORIES } from "@/lib/stories";

export function generateStaticParams() {
  return STORIES.map((s) => ({ story: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ story: string }> }): Promise<Metadata> {
  const { story } = await params;
  const { title, description, path } = explorerMetadata(story);
  return pageMetadata(title, description, path);
}

export default async function StoryPage({ params }: { params: Promise<{ story: string }> }) {
  const { story } = await params;
  return <ExplorerApp data={dataset as unknown as Dataset} initialStory={story} />;
}
