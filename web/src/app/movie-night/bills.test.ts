import { expect, it } from "vitest";
import { defaults, drawOrder, rotationLimit, movieCollections, makeBills, nightCatalog, choices } from "./bills";

const film = (id: number, director = "", actors = "", keywords: string[] = []) => ({
  tmdb_id: id, title: String(id), director, actors, genres: ["Science Fiction"], keywords,
  collection: null, runtime: 90, language: "en", rated: "PG", year: 1979, poster: null, slice: null,
});
const watch = (tmdb_id: number, date: string, rating: number | null = 80) => ({ tmdb_id, date, rating });

it("requires one connection across all films and tests the date and runtime for the whole set", () => {
  const films = [film(1,"A"), film(2,"A, B"), film(3,"B"), film(4,"A"), film(5,"C")];
  const log = [watch(1,"day1",70), watch(1,"day2",90), watch(2,"day2"), watch(3,"day2"), watch(4,"day3"), watch(5,"day2",null)];
  const catalog = nightCatalog(films, log);
  expect(catalog.map(f => f.tmdb_id)).toEqual([1,2,3,4]);
  expect(makeBills(catalog,{...defaults, minutes:270}).filter(b=>b.films.length===3)).toMatchObject([{reason:"By A",date:undefined}]);
  expect(makeBills(catalog,{...defaults, minutes:269}).filter(b=>b.films.length===3)).toEqual([]);
  expect(makeBills(catalog,defaults).some(b => b.date === "day2" && b.reason === "By A")).toBe(true);
});

it("unions people, intersects keywords, and puts wider coverage first", () => {
  const films = [film(1,"","A",["heist"]),film(2,"","B",["heist"]),film(3,"A","A",["heist"]),film(4,"","B",["witch"])];
  const catalog = nightCatalog(films,films.map(f => watch(f.tmdb_id,"day")));
  const filters = {...defaults,people:["A","B"],keywords:["heist"]};
  expect(choices(catalog,filters,"people")).toEqual([{value:"A",count:2},{value:"B",count:1}]);
  const deck = drawOrder(makeBills(catalog,filters),()=>0.5);
  expect(deck.map(b=>b.coverage)).toEqual([3,3,2]);
  expect(deck.every(b=>b.films.every(f=>f.keywords.includes("heist")))).toBe(true);
  expect(deck[0].reason).toBe("With A or B · Heists");
});

it("cycles through reasons before repeating them and leaves looser matches until last", () => {
  const films = [film(1,"X","A"),film(2,"X","B"),film(3,"X","C"),film(4,"","A")];
  const catalog = nightCatalog(films,films.map(f=>watch(f.tmdb_id,String(f.tmdb_id))));
  const draw = drawOrder(makeBills(catalog,{...defaults,decade:"Before 1980"}),()=>0.5);
  expect(draw).toHaveLength(6);
  const mixed = drawOrder(makeBills(catalog,{...defaults,minutes:270}),()=>0.5);
  expect(mixed[0].films).toHaveLength(3);
  expect(mixed.some(b=>b.films.length===2)).toBe(true);
  expect(new Set(draw.slice(0,2).map(b=>b.reason))).toEqual(new Set(["By X","With A"]));
  const manyActors = [film(1,"","A"),film(2,"","A"),film(3,"","B"),film(4,"","B"),film(5,"Y"),film(6,"Y")];
  const varied = nightCatalog(manyActors,manyActors.map(f=>watch(f.tmdb_id,"same")));
  expect(new Set(drawOrder(makeBills(varied,defaults),()=>0.5).slice(0,2).map(b=>b.kind)))
    .toEqual(new Set(["director","actor"]));
  expect(draw.at(-1)?.reason).toBe("Released before 1980");
});

it("opens a qualifying collection at its shortest pair and keeps redraws in release order", () => {
  const films = [film(1), film(2), film(3), film(4), film(5)].map((f,i) => ({
    ...f, collection: i < 4 ? "A Collection" : "B Collection", language: "ja",
    year: 2000 + i, runtime: [150,140,130,190,100][i],
  }));
  const catalog = nightCatalog(films, films.map(f => watch(f.tmdb_id,"day")));
  const tagged = nightCatalog([{...film(9),keywords:["marvel cinematic universe (mcu)"]}], [watch(9,"day")]);
  expect(tagged[0].series).toBe("Marvel");
  const [collection] = movieCollections(catalog);
  expect(movieCollections(catalog).map(c => c.name)).toEqual(["A"]);
  expect(collection.minimum).toBe(270);
  expect(makeBills(catalog,{...defaults, minutes:270},collection).map(b=>b.films.map(f=>f.tmdb_id))).toEqual([[2,3]]);
  expect(makeBills(catalog,{...defaults,minutes:610},collection).map(b=>b.films.length)).toEqual([4]);
  const draws = makeBills(catalog,{...defaults,minutes:420},collection);
  expect(draws.map(b=>b.films.map(f=>f.tmdb_id))).toContainEqual([1,2,3]);
  expect(draws.every(b=>b.films.every(f=>f.series==="A"))).toBe(true);
});

it("keeps late full-coverage matches ahead of the common combinations when a search is capped", () => {
  const films = Array.from({length:40}, (_,i) => film(i+1,"","",i < 38 ? ["a"] : i === 38 ? ["a","b"] : ["c"]));
  const catalog = nightCatalog(films, films.map(f => watch(f.tmdb_id,"day")));
  const picks = makeBills(catalog,{...defaults,minutes:300,keywords:["a","b","c"]});
  expect(picks).toHaveLength(rotationLimit);
  expect(picks.filter(b=>b.coverage===3)).toHaveLength(39);
  expect(new Set(picks.map(b=>b.films.map(f=>f.tmdb_id).join(","))).size).toBe(rotationLimit);
});
