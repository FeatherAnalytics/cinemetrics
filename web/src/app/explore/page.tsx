import { ExplorerApp } from "@/components/ExplorerApp";
import type { Dataset } from "@/lib/types";
import dataset from "../../../public/data/cinemetrics.json";

import { explorerMetadata } from "@/lib/explorerMetadata";
import { pageMetadata } from "@/lib/pageMetadata";

const { title, description, path } = explorerMetadata(null);
export const metadata = pageMetadata(title, description, path);

export default function ExplorePage() {
  return <ExplorerApp data={dataset as unknown as Dataset} />;
}
