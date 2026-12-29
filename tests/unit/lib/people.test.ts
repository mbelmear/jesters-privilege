import { personNamed, sharedNames } from "@/lib/people";
import { madeUpPerson as person } from "../../person";

const EPISODE = "https://api.spreaker.com/episode/1";
const OTHER = "https://api.spreaker.com/episode/2";

const LUTHER = person("Martin Luther", ["Luther"]);
const CALVIN = person(
  "John Calvin",
  ["Calvin"],
  [{ name: "Calvin", episode: OTHER }]
);
const JONATHAN = person("Jonathan Edwards", ["Edwards"]);
const DOUGLAS = person("Douglas Edwards", ["Edwards"]);
const PEOPLE = [LUTHER, CALVIN, JONATHAN, DOUGLAS];

const found = (name: string, episode = EPISODE) =>
  personNamed(PEOPLE, name, episode);

describe("personNamed", () => {
  it.each(["Martin Luther", "Luther", "luther", "Luther's", "Luther’s"])(
    'finds Martin Luther from "%s"',
    (name) => {
      expect(found(name)).toEqual({ person: LUTHER, problem: null });
    }
  );

  it.each(["Luther King", "Martin", "Mart", ""])(
    'finds no one from "%s", which is no one\'s whole name',
    (name) => {
      expect(found(name)).toEqual({
        person: null,
        problem: "no entry in src/content/people.ts",
      });
    }
  );

  it("finds no one from a name two people share, naming both", () => {
    expect(found("Edwards")).toEqual({
      person: null,
      problem: "it fits both Jonathan Edwards and Douglas Edwards",
    });
    expect(found("Jonathan Edwards").person).toBe(JONATHAN);
  });

  it("finds no one, and has no problem, where an Episode means someone else", () => {
    expect(found("Calvin", OTHER)).toEqual({ person: null, problem: null });
    expect(found("John Calvin", OTHER).person).toBe(CALVIN);
    expect(found("Calvin").person).toBe(CALVIN);
  });
});

describe("a name two people share", () => {
  // Ruling one out doesn't say it's the other: it may be a third.
  it("finds neither where an Episode means someone else than one of them", () => {
    const ruledOut = person(
      "Jonathan Edwards",
      ["Edwards"],
      [{ name: "Edwards", episode: OTHER }]
    );
    expect(personNamed([ruledOut, DOUGLAS], "Edwards", OTHER)).toEqual({
      person: null,
      problem: null,
    });
    expect(personNamed([ruledOut, DOUGLAS], "Edwards", EPISODE).person).toBe(
      null
    );
  });
});

describe("sharedNames", () => {
  it("lists each name that fits more than one person", () => {
    expect(sharedNames(PEOPLE)).toEqual([
      { name: "edwards", people: ["Jonathan Edwards", "Douglas Edwards"] },
    ]);
  });

  it("takes a person's own names once, however they're written", () => {
    expect(sharedNames([person("Plato", ["plato", "Plato's"])])).toEqual([]);
  });
});
