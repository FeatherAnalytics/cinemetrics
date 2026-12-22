import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ExplorerProvider, useExplorer } from "@/lib/store";
import { ThemeProvider } from "@/lib/theme";
import type { Dataset } from "@/lib/types";
import data from "../../../public/data/cinemetrics.json";
import { MonthlyPace } from "../stats/MonthlyPace";
import { RatingDriversPanel } from "../stats/RatingDriversPanel";
import { ResidualDotStack } from "../ResidualDotStack";
import { CopyChartLink } from "../CopyChartLink";
import { PosterBarcode } from "../PosterBarcode";
import { CountryBars } from "../CountryBars";
import { StatBar } from "../StatBar";

const library = data as unknown as Dataset;

function stubClipboard() {
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  return writeText;
}

function Controls() {
  const { setYearRange, toggleGenre, setRewatch, setStory, setText } = useExplorer();
  return (
    <>
      <input aria-label="Title" onChange={(event) => setText("title", event.target.value)} />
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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

it("only highlights countries with ten distinct films with known hearts", () => {
  const films = library.films.slice(0, 20).map((f, i) => ({
    ...f, production_countries: [i < 10 ? "US" : "IT"], genres: [i < 10 ? "Drama" : "Horror"],
  }));
  const watches = [...films, films[10]].map((f, i) => ({
    ...library.watches[i], tmdb_id: f.tmdb_id, liked: i === 19 ? null : i < 10,
  }));
  const view = mount(<CountryBars />, { ...library, films, watches });
  expect(view.container.textContent).toMatch(/United States.*10 films with known heart status/);
  fireEvent.click(view.getByText("Horror"));
  expect(view.container.textContent).not.toContain("known heart status");
});

it("reopens a copied Watchlist link with its filters and restores them on Back", () => {
  const watchlist = library.watchlist!.slice(0, 2).map((f, i) => ({
    ...f, genres: [i ? "Drama" : "Horror"],
  }));
  const dataset = { ...library, watchlist };
  const chart = <><StatBar /><CopyChartLink anchor="chart-wlgenres" title="Genres" /></>;
  const writeText = stubClipboard();
  const sender = mount(chart, dataset);
  fireEvent.click(sender.getByText("Watchlist"));
  fireEvent.click(sender.getByText("Horror"));
  fireEvent.click(sender.getByLabelText("Copy link to Genres"));
  const [link] = writeText.mock.calls[0];
  expect(link).toBe(`${location.origin}/s/watchlist/?genres=Horror#chart-wlgenres`);
  sender.unmount();

  window.history.replaceState(null, "", link);
  const reader = mount(chart, dataset);
  const count = () => reader.getByText("on the list").previousElementSibling?.textContent;
  expect(count()).toBe("1");
  fireEvent.click(reader.getByText("Horror"));
  expect(count()).toBe("2");
  window.history.replaceState(null, "", link);
  fireEvent(window, new PopStateEvent("popstate"));
  expect(count()).toBe("1");
});

it("coalesces typing, copies the latest title immediately and cancels on Back", () => {
  vi.useFakeTimers();
  const writeText = stubClipboard();
  const replace = vi.spyOn(window.history, "replaceState");
  const view = mount(<CopyChartLink anchor="chart-ratings" title="Ratings" />);
  const type = (value: string) => fireEvent.change(view.getByLabelText("Title"), { target: { value } });
  type("a");
  type("al");
  type("alien");
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(view.getByLabelText("Copy link to Ratings"));
  expect(writeText).toHaveBeenCalledWith(`${location.origin}/?title=alien#chart-ratings`);
  vi.advanceTimersByTime(300);
  expect(replace).toHaveBeenCalledTimes(1);
  expect(location.search).toBe("?title=alien");

  type("aliens");
  window.history.replaceState(null, "", "/");
  fireEvent(window, new PopStateEvent("popstate"));
  vi.advanceTimersByTime(300);
  expect(location.search).toBe("");
});

it("browses the poster barcode with one tab stop and selects every watch of a film", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const films = library.films.slice(0, 2);
  const watches = [0, 1, 1].map((id, i) => ({
    ...library.watches[i], tmdb_id: films[id].tmdb_id, date: `2025-01-0${i + 1}`,
  }));
  const view = mount(<PosterBarcode />, { films, watches });
  const bar = view.getByRole("slider");
  expect(bar.tabIndex).toBe(0);
  fireEvent.focus(bar);
  fireEvent.keyDown(bar, { key: "ArrowRight" });
  expect(bar.getAttribute("aria-valuetext")).toContain(films[1].title);
  expect(view.getByRole("tooltip").textContent).toContain(films[1].title);
  fireEvent.keyDown(bar, { key: "Enter" });
  expect(bar.getAttribute("aria-valuemax")).toBe("2");
  fireEvent.keyDown(bar, { key: " " });
  expect(bar.getAttribute("aria-valuemax")).toBe("3");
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
