import data from "../../public/data/cinemetrics.json";
import { buildDiary } from "@/components/home/diary";
import { FilmDiary } from "@/components/home/FilmDiary";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata("Cinemetrics · Film diary", "A personal film diary in poster slices, favorite films, repeat viewings and director histories.", "./");

export default function HomePage() {
  return <FilmDiary diary={buildDiary(data)} />;
}
