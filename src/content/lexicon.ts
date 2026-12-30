import type { LexiconEntry } from "@/lib/lexicon";

// The Lexicon (GLOSSARY.md): the theological terms the show uses, for the AI
// that writes for the site and never for a page, so it stays out of `content`
// (index.ts). Both of the Episode writer's prompts hold it
// (scripts/writer-copy.ts).
//
// To add a term (docs/episode-writer.md, Person cards and the Lexicon): define
// it neutrally, as those who hold the view would, without saying whether
// they're right, and list only mishearings a raw Transcript has. Michael or Dan
// approves each definition before it merges.
export const lexicon = [
  {
    term: "eschatology",
    forms: ["eschatological", "eschatologically"],
    mishearings: [],
    definition:
      "What someone believes the Bible teaches about the last things: Christ's return, the resurrection, the judgement, and the new heavens and new earth. The views of the millennium, the thousand years of Revelation 20, are part of it.",
  },
  {
    term: "amillennialism",
    forms: ["amillennial", "amillennialist", "amill"],
    mishearings: ["all male", "uh, mill"],
    definition:
      "The view that the thousand years of Revelation 20 are symbolic and stand for the present age, in which Christ reigns from heaven. Those who hold it expect him to return once, at the end of this age, to raise the dead, judge, and make all things new.",
  },
  {
    term: "postmillennialism",
    forms: ["postmillennial", "postmillennialist", "post-mill"],
    mishearings: ["post-emote", "post mill"],
    definition:
      "The view that Christ will return after the millennium, which those who hold it understand as a long age in which the gospel spreads and brings most of the world to faith before he comes.",
  },
  {
    term: "premillennialism",
    forms: [
      "premillennial",
      "premillennialist",
      "pre-mill",
      "historic pre-mill",
    ],
    mishearings: ["pre-emote"],
    definition:
      "The view that Christ will return before the millennium and then reign on earth for that time. Historic premillennialism expects one return, after the tribulation; dispensational premillennialism expects Christ to take the church up before the tribulation, then return to reign.",
  },
  {
    term: "dispensationalism",
    forms: ["dispensational", "dispensationalist", "dispensational pre-mill"],
    mishearings: [],
    definition:
      "A way of reading the Bible as a series of eras, or dispensations, in which God deals with people in different ways. Those who hold it distinguish Israel from the church and expect God's promises to Israel to be fulfilled to Israel, usually with a rapture of the church before the tribulation.",
  },
  {
    term: "credobaptism",
    forms: ["credobaptist", "believer's baptism"],
    mishearings: [],
    definition:
      "The practice of baptising only those who profess faith for themselves. Those who hold it believe that baptism is a sign of the faith of the person baptised.",
  },
  {
    term: "paedobaptism",
    forms: ["paedobaptist", "infant baptism"],
    mishearings: [],
    definition:
      "The practice of baptising the infant children of believers, as well as adults who come to faith. Reformed Christians who hold it believe that baptism is a sign of God's covenant, which includes believers' children as circumcision did.",
  },
  {
    term: "covenantal",
    forms: ["covenant theology", "covenantalism"],
    mishearings: [],
    definition:
      "Reading the Bible as one story told through God's covenants with his people. Those who hold covenant theology see one people of God across both Testaments, saved by grace through faith, and many of them baptise their infants for that reason.",
  },
  {
    term: "presuppositional",
    forms: [
      "presuppositionalism",
      "presuppositional apologetics",
      "presuppositions",
    ],
    mishearings: ["presubpositional"],
    definition:
      "A way of defending the faith, associated with Cornelius Van Til, that starts from the truth of the Bible instead of arguing up to it from neutral ground. Those who hold it believe that everyone reasons from basic commitments, and that logic, morality and science make sense only if the God of the Bible exists. A presupposition is one of those commitments.",
  },
  {
    term: "AOG",
    forms: ["Assemblies of God"],
    mishearings: [],
    definition:
      "The Assemblies of God, a Pentecostal fellowship of churches. It teaches that baptism in the Holy Spirit is an experience after conversion, first shown by speaking in tongues, and that gifts such as healing and prophecy are for the church today.",
  },
] as const satisfies readonly LexiconEntry[];
