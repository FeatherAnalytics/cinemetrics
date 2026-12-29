import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import dataset from "../../../public/data/cinemetrics.json";
import { PlaneMarker, planePath, TRAVEL_DAYS, travelLeg, type TravelLeg } from "../travel";
import type { Dataset } from "../types";

const data = dataset as unknown as Dataset;

const watchedDates = new Set(data.watches.map((w) => w.date));

describe("the curated travel days against the published watch log", () => {
  it("marks only days with a watch, so a mistyped date fails", () => {
    for (const date of Object.keys(TRAVEL_DAYS)) expect(watchedDates.has(date), date).toBe(true);
  });

  it("keeps the two undirected trips exactly a week apart", () => {
    // The 2019 legs were given with directions. These two pairs were not, and the
    // seven-day gap is the whole basis for calling the first outbound and the
    // second the return. If that gap ever stops holding, the assumption in
    // `TRAVEL_DAYS` needs re-checking rather than quietly carrying on.
    for (const [out, home] of [
      ["2021-12-03", "2021-12-10"],
      ["2023-10-03", "2023-10-10"],
    ]) {
      expect(TRAVEL_DAYS[out]).toBe("depart");
      expect(TRAVEL_DAYS[home]).toBe("return");
      const days = (Date.parse(home) - Date.parse(out)) / 86_400_000;
      expect(days, `${out} to ${home}`).toBe(7);
    }
  });
});

describe("travelLeg", () => {
  it("answers for any row carrying a date, watch or not", () => {
    expect(travelLeg({ date: "2019-09-18" })).toBe("depart");
    expect(travelLeg({ date: "2019-10-18" })).toBe("level");
    expect(travelLeg({ date: "2021-12-10" })).toBe("return");
  });

  it("returns null for a day spent on the ground", () => {
    expect(travelLeg({ date: "2024-06-20" })).toBeNull();
  });

  it("marks every watch on a travel day, not one of them", () => {
    // The difference from the solstice, which keys on {tmdb_id, date}. 2019-09-18
    // holds four watches and all four are flights.
    const onPeak = data.watches.filter((w) => w.date === "2019-09-18");
    expect(onPeak.length).toBeGreaterThan(1);
    for (const w of onPeak) expect(travelLeg(w)).toBe("depart");
  });
});

/** Every coordinate pair in a closed `M x,y L x,y ... Z` outline. */
function coords(d: string): [number, number][] {
  return (d.match(/-?[\d.]+,-?[\d.]+/g) ?? []).map((p) => {
    const [x, y] = p.split(",").map(Number);
    return [x, y] as [number, number];
  });
}

describe("planePath", () => {
  it("draws a closed twenty-point silhouette around the point it is given", () => {
    // Was a four-point dart. The count is pinned because the doc comment quotes it
    // as the price of the shape, and a comment quoting a number the code no longer
    // produces is worse than no comment.
    const d = planePath(100, 50, 5);
    expect(coords(d).length).toBe(20);
    expect(d.startsWith("M105.00,50.00")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
  });

  it("puts the nose on the +x axis at exactly r", () => {
    // Every caller rotates about the center to point the mark along its leg, so a
    // nose off the axis would aim every angle slightly wrong.
    const [nose] = coords(planePath(0, 0, 10));
    expect(nose[0]).toBeCloseTo(10, 5);
    expect(nose[1]).toBeCloseTo(0, 5);
  });

  it("is mirror-symmetric about its own axis", () => {
    // The property the leg rotation rests on: a symmetric outline is only ever
    // TILTED by the angle. The rejected side profile was asymmetric and read wrong
    // at +35 for exactly this reason.
    const ys = coords(planePath(0, 0, 10))
      .map(([, y]) => y)
      .sort((a, b) => a - b);
    for (let i = 0; i < ys.length; i++) {
      expect(ys[i]).toBeCloseTo(-ys[ys.length - 1 - i], 5);
    }
  });

  it("keeps every tip inside 1.01r, so marks laid out on r do not collide", () => {
    const worst = Math.max(...coords(planePath(0, 0, 10)).map(([x, y]) => Math.hypot(x, y)));
    expect(worst).toBeLessThanOrEqual(10.1);
  });

  it("scales linearly with r and translates with the center", () => {
    const at1 = coords(planePath(0, 0, 1));
    const at6 = coords(planePath(0, 0, 6));
    const moved = coords(planePath(100, 50, 6));
    expect(at6.length).toBe(at1.length);
    for (let i = 0; i < at1.length; i++) {
      expect(at6[i][0]).toBeCloseTo(at1[i][0] * 6, 1);
      expect(at6[i][1]).toBeCloseTo(at1[i][1] * 6, 1);
      expect(moved[i][0]).toBeCloseTo(at6[i][0] + 100, 1);
      expect(moved[i][1]).toBeCloseTo(at6[i][1] + 50, 1);
    }
  });

  it("stays lighter than the dot it replaces at the shipping size", () => {
    // The measurement the promotion turned on, and the guard on the size default.
    // Shape is cheap, size is not: this must keep costing less ink than an r 3.5
    // dot, or the mark has quietly become the heaviest thing in the lane.
    const pts = coords(planePath(0, 0, 5));
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      sum += x1 * y2 - x2 * y1;
    }
    const area = Math.abs(sum) / 2;
    const dotArea = Math.PI * 3.5 ** 2;
    expect(area).toBeCloseTo(26.9, 1);
    expect(area / dotArea).toBeLessThan(1);
    expect(area / dotArea).toBeCloseTo(0.7, 2);
  });
});

describe("PlaneMarker", () => {
  it("angles the nose up leaving, down returning, and flat mid-trip", () => {
    const rotation = (leg: TravelLeg) => {
      const { container } = render(
        <svg>
          <PlaneMarker x={10} y={20} leg={leg} />
        </svg>,
      );
      return container.querySelector("path")!.getAttribute("transform");
    };
    // SVG rotates clockwise with y pointing down, so a nose-up climb is negative.
    //
    // Asserted on the RENDERED transform string of the component under test, and
    // on all three legs. An earlier guard elsewhere checked only that "some path on
    // the page carried rotate(-35 ...)", which the real PlaneMarker satisfied no
    // matter what the code being tested did, and a 15-degree drift went green.
    expect(rotation("depart")).toBe("rotate(-35 10 20)");
    expect(rotation("return")).toBe("rotate(35 10 20)");
    expect(rotation("level")).toBe("rotate(0 10 20)");
  });

  it("keeps depart and return exactly opposite, and level flat", () => {
    // The angles are a set, not three independent numbers: an outbound climb and a
    // homeward descent that did not mirror each other would make the two legs
    // unreadable against one another.
    const angle = (leg: TravelLeg) => {
      const { container } = render(
        <svg>
          <PlaneMarker x={0} y={0} leg={leg} />
        </svg>,
      );
      return Number(container.querySelector("path")!.getAttribute("transform")!.match(/-?[\d.]+/)![0]);
    };
    expect(angle("depart")).toBe(-angle("return"));
    expect(angle("level")).toBe(0);
    expect(angle("depart")).toBeLessThan(0);
  });

  it("defaults to r 5, the size the shape was measured at", () => {
    // Pinned because `planePath`'s whole weight argument is stated at r 5. Raising
    // the default silently would invalidate the comment above it.
    const { container } = render(
      <svg>
        <PlaneMarker x={0} y={0} leg="level" />
      </svg>,
    );
    expect(container.querySelector("path")!.getAttribute("d")).toBe(planePath(0, 0, 5));
  });

  it("defaults to the light ink so pure callers see stable output", () => {
    const { container } = render(
      <svg>
        <PlaneMarker x={0} y={0} leg="depart" />
      </svg>,
    );
    expect(container.querySelector("path")!.getAttribute("fill")).toBe("#0b0b0b");
  });
});
