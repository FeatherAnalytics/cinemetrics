import type { Metadata } from "next";
import { Lab } from "@/components/lab/Lab";
import type { Dataset } from "@/lib/types";
import dataset from "../../../public/data/cinemetrics.json";

// The wordmark dot opens this unindexed collection of chart experiments.
export const metadata: Metadata = { title: "the lab", robots: { index: false } };

export default function Page() {
  return <Lab data={dataset as unknown as Dataset} />;
}
