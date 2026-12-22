import { fireEvent, render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ExplorerProvider, useExplorer } from "@/lib/store";
import { ThemeProvider } from "@/lib/theme";
import type { Dataset } from "@/lib/types";
import data from "../../../public/data/cinemetrics.json";
import { MonthlyPace } from "../stats/MonthlyPace";
import { RatingDriversPanel } from "../stats/RatingDriversPanel";
import { ResidualDotStack } from "../ResidualDotStack";
import { StatBar } from "../StatBar";

const library = data as unknown as Dataset;

function Controls() {
  const { setYearRange, toggleGenre, setRewatch, setStory } = useExplorer();
  return (
    <>
      <button onClick={() => setYearRange([2025, 2025])}>2025</button>
      <button onClick={() => toggleGenre("Horror")}>Horror</button>
      <button onClick={() => setRewatch("rewatch")}>Returns</button>
      <button onClick={() => setStory("watchlist")}>Watchlist</button>
    </>
  );
}

function mount(chart: ReactNode, dataset = library) {
  return render(
    <ThemeProvider>
      <ExplorerProvider data={dataset}>
        <Controls />
        {chart}
      </ExplorerProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

it("keeps all 30 April days after a genre narrows a full year to one watch", () => {
  const films = library.films.slice(0, 2).map((f, i) => ({ ...f, genres: [i ? "Drama" : "Horror"] }));
  const watches = ["2024-03-02", "2025-04-10", "2025-04-11", "2026-01-04"].map((date, i) => ({
    ...library.watches[0], date, tmdb_id: films[i === 1 ? 0 : 1].tmdb_id,
  }));
  const view = mount(<MonthlyPace />, { films, watches });
  fireEvent.click(view.getByText("2025"));
  expect(view.getByLabelText("Apr, 2.0")).toBeTruthy();
  fireEvent.click(view.getByText("Horror"));
  fireEvent.mouseEnter(view.getByLabelText("Apr, 1.0"));
  expect(view.container.textContent).toContain("1 watch in 30 days");
});

it("keeps a film's full-library residual when it is the only film in view", () => {
  const films = library.films
    .filter((f) => f.metascore != null && f.rt_rating != null && f.imdb_rating != null)
    .slice(0, 10)
    .map((f, i) => ({ ...f, tmdb_id: i, genres: [i ? "Drama" : "Horror"] }));
  const watches = films.map((f, i) => ({ ...library.watches[i], tmdb_id: f.tmdb_id }));
  const view = mount(<ResidualDotStack />, { films, watches });
  for (const dot of view.container.querySelectorAll("circle")) {
    fireEvent.mouseEnter(dot);
    if (view.container.textContent!.includes(films[0].title)) break;
  }
  const score = view.getByText(/Model estimate/).textContent;
  fireEvent.click(view.getByText("Horror"));
  expect(view.container.querySelectorAll("circle")).toHaveLength(1);
  fireEvent.mouseEnter(view.container.querySelector("circle")!);
  expect(view.getByText(/Model estimate/).textContent).toBe(score);
});

it("switches to the ratings in view and hides full-log tests on a rewatch filter", () => {
  const view = mount(<RatingDriversPanel />);
  expect(view.getByText(/First Watch only/)).toBeTruthy();
  fireEvent.click(view.getByText("Returns"));
  const ratings = library.watches.filter((w) => w.rewatch && w.rating != null);
  const mid = ratings.filter((w) => w.rating! >= 60 && w.rating! <= 80).length;
  expect(view.container.textContent).toContain(`${Math.round(100 * mid / ratings.length)}% of ${ratings.length} ratings`);
  expect(view.queryByRole("table")).toBeNull();
});

it("counts only unseen runtimes and discloses missing ones", () => {
  const watchlist = [120, 240, null].map((runtime, i) => ({
    ...library.watchlist![i], runtime, watched: i === 1,
  }));
  const view = mount(<StatBar />, { ...library, watchlist });
  fireEvent.click(view.getByText("Watchlist"));
  expect(view.container.textContent).toContain("2 hours");
  expect(view.container.textContent).toContain("1 of 2 unseen timed");
});
