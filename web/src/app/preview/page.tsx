import type { Metadata } from "next";
import data from "../../../public/data/cinemetrics.json";
import { buildDiary } from "./diary";
import { Preview } from "./Preview";

export const metadata: Metadata = {
  title: "Film diary · cinemetrics",
  robots: { index: false, follow: false },
};

export default function PreviewPage() {
  return <Preview diary={buildDiary(data)} />;
}
