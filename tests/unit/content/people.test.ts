import { people } from "@/content/people";
import { personNamed, sharedNames } from "@/lib/people";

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
    expect(person?.link.href).toMatch(/Tom_Holland_\(author\)$/);
  });
});
