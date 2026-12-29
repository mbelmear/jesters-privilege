/**
 * @jest-environment node
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { people } from "@/content/people";
import {
  isCcLicence,
  personNamed,
  PICTURE,
  sharedNames,
  type PersonPicture,
} from "@/lib/people";
import { repoRoot } from "../../paths";

const pictures = people.flatMap((person) =>
  "picture" in person ? [{ name: person.name, picture: person.picture }] : []
);

describe("the Person cards' pictures", () => {
  it.each(pictures)(
    "$name's is in the repo, at the one size",
    async ({ picture }) => {
      const { width, height, format } = await sharp(
        join(repoRoot, "public", picture.src)
      ).metadata();
      expect({ width, height, format }).toEqual({ ...PICTURE, format: "webp" });
      expect(picture.alt).not.toBe("");
    }
  );

  it("are all shown: public/people/ holds no other file", () => {
    expect(readdirSync(join(repoRoot, "public/people")).sort()).toEqual(
      pictures.map(({ picture }) => picture.src.replace("/people/", "")).sort()
    );
  });

  // Creative Commons asks for the photographer by name.
  it.each(pictures.filter(({ picture }) => isCcLicence(picture.rights)))(
    "$name's names its photographer",
    ({ picture }) => {
      expect(picture.credit).toMatch(/^Photo: \S/);
    }
  );

  // Someone new without one joins this list, so it's a choice.
  it("have no rights but those the card can credit", () => {
    // The typecheck fails if this one is ever allowed without its credit.
    // @ts-expect-error -- a non-commercial licence
    const refused: PersonPicture["rights"] = "CC BY-NC 2.0";
    expect(isCcLicence(refused)).toBe(false);
  });

  it("are missing only where none is free to use", () => {
    expect(
      people.filter((person) => !("picture" in person)).map(({ name }) => name)
    ).toEqual([
      "Martyn Lloyd-Jones",
      "Gregory A. Wills",
      "Donald McGavran",
      "Tim LaHaye",
      "Robertson McQuilkin",
    ]);
  });
});

describe("the people behind the Person cards", () => {
  // A shared name's notes stay plain, so sharing one is a choice: list it here.
  it("share no name unnoticed", () => {
    expect(sharedNames(people)).toEqual([]);
  });

  // Every person the live Episodes' Margin notes named on 2026-12-29, as the
  // notes write them (the `transcripts` branch).
  it.each([
    ["John Piper", "John Piper"],
    ["John MacArthur", "John MacArthur"],
    ["Driscoll", "Mark Driscoll"],
    ["Keller", "Tim Keller"],
    ["Steven Furtick", "Steven Furtick"],
    ["Tullian Tchividjian", "Tullian Tchividjian"],
    ["Martyn Lloyd-Jones", "Martyn Lloyd-Jones"],
    ["Osteen", "Joel Osteen"],
    ["Gregory Wills", "Gregory A. Wills"],
    ["Billy Graham", "Billy Graham"],
    ["Tom Holland", "Tom Holland"],
    ["John Chrysostom", "John Chrysostom"],
    ["Nero", "Nero"],
    ["Charlie Kirk", "Charlie Kirk"],
    ["Jean-Jacques Rousseau", "Jean-Jacques Rousseau"],
    ["Donald McGavran", "Donald McGavran"],
    ["Tim LaHaye", "Tim LaHaye"],
    ["Van Til", "Cornelius Van Til"],
    ["Justin Martyr", "Justin Martyr"],
    ["Irenaeus", "Irenaeus"],
    ["Tertullian", "Tertullian"],
    ["Augustine", "Augustine of Hippo"],
    ["Fanny Crosby", "Fanny Crosby"],
    ["Robertson McQuilkin", "Robertson McQuilkin"],
    ["Rob Bell", "Rob Bell"],
    ["Plato", "Plato"],
    ["Aristotle", "Aristotle"],
    ["Iain Murray", "Iain H. Murray"],
    ["Luther", "Martin Luther"],
    ["Calvin", "John Calvin"],
    ["Zwingli", "Huldrych Zwingli"],
    ["Grudem", "Wayne Grudem"],
    ["John Frame", "John Frame"],
    ["Bavinck", "Herman Bavinck"],
    ["Matt Yglesias", "Matthew Yglesias"],
    ["Kevin DeYoung", "Kevin DeYoung"],
  ])('know "%s" as %s', (noted, name) => {
    expect(personNamed(people, noted, "any Episode").person?.name).toBe(name);
  });

  it("include the historian Tom Holland, not the actor", () => {
    const { person } = personNamed(people, "Tom Holland", "any Episode");
    expect(person?.sources[0].url).toMatch(/Tom_Holland_\(author\)$/);
  });
});
