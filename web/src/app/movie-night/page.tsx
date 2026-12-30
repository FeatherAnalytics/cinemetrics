import Link from "next/link";
import data from "../../../public/data/cinemetrics.json";
import { ThemeToggle } from "@/components/ThemeToggle";
import { pageMetadata } from "@/lib/pageMetadata";
import { nightCatalog } from "./bills";
import { NightPicker } from "./NightPicker";
import s from "./page.module.css";

export const metadata = pageMetadata("Movie night · Cinemetrics", "Plan a movie night from films rated four stars or higher in the diary.", "movie-night/");

export default function MovieNightPage() {
  return <main className={s.page}>
    <header><Link href="/">cinemetrics.</Link><ThemeToggle /></header>
    <h1>Movie night</h1>
    <p>Pick a movie night from films that average at least four stars in the diary.</p>
    <NightPicker catalog={nightCatalog(data.films, data.watches)} />
  </main>;
}
