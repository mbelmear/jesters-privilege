import type { Person } from "@/lib/people";

// The people behind the Person cards (GLOSSARY.md): a person Margin note that
// names one shows their full name and opens their card. A note naming anyone
// else stays a plain name, and the build log names each person with no entry
// (src/lib/episode-feed.ts), so one can come later or never.
//
// To add someone (docs/episode-writer.md, Person cards and the Lexicon):
// - `name` in full, and in `aliases` each other name a note may use for them. A
//   surname others share is better left out: a name that fits two people finds
//   neither.
// - `about` says who they are and what they're known for, neutrally: no praise,
//   no verdict. Someone widely known for a controversy, or whose ministry ended
//   in one, gets one sentence more: documented events, never rumour, and
//   criticism credited to whoever makes it, never in the site's own voice. It
//   is `draft: true` until a Jester approves it.
// - `picture` is a file from Wikimedia Commons that is free to use, saved in
//   public/people/ (docs/episode-writer.md says how). Leave it out when there's
//   none.
// - `sources` holds a page for every fact. All were read on 2026-12-29.
// - `meansSomeoneElse` names an Episode, by feed GUID, where one of their names
//   is someone else's, such as a friend called Calvin.
// - No church the Jesters belong to is named (docs/spec.md, About), nor another
//   that shares its name.

const wikipedia = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

// A person whose facts all come from their page on Wikipedia.
const allOf = (page: string) =>
  [{ url: wikipedia(page), supports: "the dates and every fact" }] as const;

export const people = [
  {
    name: "John Piper",
    aliases: ["Piper"],
    years: "born 1946",
    about: {
      text: [
        "American theologian and author who was a pastor of Bethlehem Baptist Church in Minneapolis for 33 years. He founded the ministry Desiring God, named after his book of 1986.",
      ],
    },
    picture: {
      src: "/people/john-piper.webp",
      alt: "John Piper preaching, smiling",
      credit: "Photo: Micah Chiang, 2010",
      source:
        "https://commons.wikimedia.org/wiki/File:Photo_of_John_Piper,_Oct_2010_(cropped2).jpg",
      rights: "CC BY 2.0",
    },
    sources: allOf("John_Piper_(theologian)"),
  },
  {
    name: "John MacArthur",
    aliases: ["MacArthur"],
    years: "1939–2025",
    about: {
      text: [
        "American pastor of Grace Community Church in Sun Valley, California, from 1969 until his death. He was known for expository preaching, the broadcast ministry Grace to You and ",
        { em: "The MacArthur Study Bible" },
        ".",
      ],
    },
    picture: {
      src: "/people/john-macarthur.webp",
      alt: "John MacArthur speaking at a pulpit",
      credit: "Photo: IslandsEnd, 2013",
      source:
        "https://commons.wikimedia.org/wiki/File:John_F._MacArthur_Jr._(3x4_cropped).JPG",
      rights: "CC0",
    },
    sources: allOf("John_MacArthur_(American_pastor)"),
  },
  {
    name: "Mark Driscoll",
    aliases: ["Driscoll"],
    years: "born 1970",
    about: {
      text: [
        "American pastor who co-founded Mars Hill Church in Seattle. He resigned in 2014 after an elders' investigation into his leadership, and the church dissolved soon after. ",
        { em: "Christianity Today" },
        "'s podcast ",
        { em: "The Rise and Fall of Mars Hill" },
        " tells the story.",
      ],
    },
    picture: {
      src: "/people/mark-driscoll.webp",
      alt: "Mark Driscoll teaching in front of a screen",
      credit: "Photo: Mollie.hanke, 2017",
      source:
        "https://commons.wikimedia.org/wiki/File:PMD_JohnsGospel_(crop).jpg",
      rights: "CC BY 4.0",
    },
    sources: [
      {
        url: wikipedia("Mark_Driscoll"),
        supports: "the year he was born, and co-founding Mars Hill Church",
      },
      {
        url: "https://www.christianitytoday.com/2014/10/mark-driscoll-resigns-from-mars-hill",
        supports: "the investigation, what it found, and his resignation",
      },
      {
        url: wikipedia("Mars_Hill_Church"),
        supports: "the church dissolving on 1 January 2015",
      },
      {
        url: "https://www.christianitytoday.com/podcasts/the-rise-and-fall-of-mars-hill/",
        supports: "the podcast",
      },
    ],
  },
  {
    name: "Tim Keller",
    aliases: ["Keller", "Timothy Keller", "Timothy J. Keller"],
    years: "1950–2023",
    about: {
      text: [
        "American Presbyterian pastor and apologist who founded a church in New York City. His books include ",
        { em: "The Reason for God" },
        " and ",
        { em: "The Prodigal God" },
        ".",
      ],
    },
    picture: {
      src: "/people/tim-keller.webp",
      alt: "Tim Keller speaking, one hand raised",
      credit: "Photo: Frank Licorice, 2006",
      source: "https://commons.wikimedia.org/wiki/File:Timothy_Keller.jpg",
      rights: "CC BY-SA 2.0",
    },
    sources: allOf("Tim_Keller_(pastor)"),
  },
  {
    name: "Steven Furtick",
    aliases: ["Furtick"],
    years: "born 1980",
    about: {
      text: [
        "American pastor who founded Elevation Church in Charlotte, North Carolina, in 2006, and writes songs with Elevation Worship. Critics, including the theologian Owen Strachan, call his teaching false: Strachan objected in 2021 when Furtick wrote that following Jesus doesn't change you into something else but \"reveals who you've been all along\".",
      ],
    },
    picture: {
      src: "/people/steven-furtick.webp",
      alt: "Steven Furtick smiling at the camera",
      credit: "Photo: Elevationdigital, 2023",
      source:
        "https://commons.wikimedia.org/wiki/File:Steven_Furtick_in_2023.jpg",
      rights: "CC BY 4.0",
    },
    sources: [
      {
        url: wikipedia("Steven_Furtick"),
        supports: "the year he was born, the church and the songs",
      },
      {
        url: "https://churchleaders.com/news/408339-steven-furtick-facebook-post-ignites-false-teacher-claims.html",
        supports: "Furtick's words, and Strachan's answer to them",
      },
    ],
  },
  {
    name: "Tullian Tchividjian",
    aliases: ["Tchividjian"],
    years: "born 1972",
    about: {
      text: [
        "American pastor and author, and a grandson of Billy Graham. He resigned from Coral Ridge Presbyterian Church in Florida in 2015 after admitting an affair, and his presbytery removed him from ministry; he started another church, The Sanctuary, in 2019.",
      ],
    },
    picture: {
      src: "/people/tullian-tchividjian.webp",
      alt: "Tullian Tchividjian speaking into a microphone",
      credit: "Photo: RevDanTheMan, 2019",
      source: "https://commons.wikimedia.org/wiki/File:Tullian_Tchividjian.jpg",
      rights: "CC BY-SA 4.0",
    },
    sources: [
      {
        url: wikipedia("Tullian_Tchividjian"),
        supports: "the year he was born, his grandfather, and The Sanctuary",
      },
      {
        url: "https://www.christianitytoday.com/2015/07/tullian-tchividjian-resigns-after-admitting-inappropiate-re",
        supports: "the affair he admitted, and his resignation",
      },
      {
        url: "https://www.christianitytoday.com/2015/08/tullian-tchividjian-files-for-divorce/",
        supports: "the presbytery deposing him on 11 August 2015",
      },
    ],
  },
  {
    name: "Martyn Lloyd-Jones",
    aliases: ["Lloyd-Jones", "D. Martyn Lloyd-Jones"],
    years: "1899–1981",
    about: {
      text: [
        "Welsh minister and medical doctor who preached at Westminster Chapel in London for almost 30 years. His book ",
        { em: "Preaching and Preachers" },
        " sets out his views on preaching.",
      ],
    },
    sources: allOf("Martyn_Lloyd-Jones"),
  },
  {
    name: "Joel Osteen",
    aliases: ["Osteen"],
    years: "born 1963",
    about: {
      text: [
        'American pastor of Lakewood Church in Houston, Texas, since 1999, known for his televised services and best-selling books. Critics, including the theologian Michael Horton, who called his message "a cotton candy gospel" on CBS in 2007, say it leaves out sin, suffering and redemption.',
      ],
    },
    picture: {
      src: "/people/joel-osteen.webp",
      alt: "Joel Osteen preaching, smiling",
      credit: "Photo: RobertMWorsham, 2016",
      source:
        "https://commons.wikimedia.org/wiki/File:Joel_Osteen_Preaching_(cropped).jpg",
      rights: "CC BY-SA 4.0",
    },
    sources: [
      {
        url: wikipedia("Joel_Osteen"),
        supports: "the year he was born, the church, the services and books",
      },
      {
        url: "https://www.cbsnews.com/news/joel-osteen-answers-his-critics/",
        supports: "Horton's criticism and his words",
      },
    ],
  },
  {
    name: "Gregory A. Wills",
    aliases: ["Gregory Wills", "Greg Wills"],
    years: null,
    about: {
      text: [
        "American church historian and professor at The Southern Baptist Theological Seminary in Kentucky. He wrote its history, ",
        { em: "Southern Baptist Theological Seminary, 1859–2009" },
        ".",
      ],
    },
    sources: [
      {
        url: "https://www.sbts.edu/faculty/greg-wills/",
        supports: "his post and his field",
      },
      {
        url: "https://www.thegospelcoalition.org/themelios/review/southern-baptist-theological-seminary-1859-2009/",
        supports: "the book",
      },
    ],
  },
  {
    name: "Billy Graham",
    aliases: [],
    years: "1918–2018",
    about: {
      text: [
        "American evangelist who preached to stadium crowds around the world, and on radio and television, in a career of more than six decades.",
      ],
    },
    picture: {
      src: "/people/billy-graham.webp",
      alt: "Billy Graham in a suit and tie",
      credit: "Photo: Warren K. Leffler, 1966",
      source:
        "https://commons.wikimedia.org/wiki/File:Billy_Graham_bw_photo,_April_11,_1966.jpg",
      rights: "Public domain",
    },
    sources: allOf("Billy_Graham"),
  },
  {
    name: "Tom Holland",
    aliases: [],
    years: "born 1968",
    about: {
      text: [
        "British historian and novelist who presents the podcast ",
        { em: "The Rest Is History" },
        " with Dominic Sandbrook. His book ",
        { em: "Dominion" },
        " is about the Christian roots of Western morality.",
      ],
    },
    picture: {
      src: "/people/tom-holland.webp",
      alt: "Tom Holland, the historian, at a book festival",
      credit: "Photo: Mateusz Malta, 2026",
      source:
        "https://commons.wikimedia.org/wiki/File:Tom_Holland_at_Edinburgh_International_Book_Festival_2026.jpg",
      rights: "CC BY-SA 4.0",
    },
    sources: allOf("Tom_Holland_(author)"),
  },
  {
    name: "John Chrysostom",
    aliases: ["Chrysostom"],
    years: "c. 347–407",
    about: {
      text: [
        'Church Father and Archbishop of Constantinople, known for his preaching, particularly on the poor. Chrysostom means "golden-mouthed".',
      ],
    },
    picture: {
      src: "/people/john-chrysostom.webp",
      alt: "A gold mosaic of John Chrysostom in a bishop's robes, with a halo",
      credit: "Mosaic in Hagia Sophia, Constantinople, about 1,000 years old",
      source: "https://commons.wikimedia.org/wiki/File:Johnchrysostom.jpg",
      rights: "Public domain",
    },
    sources: allOf("John_Chrysostom"),
  },
  {
    name: "Nero",
    aliases: [],
    years: "AD 37–68",
    about: {
      text: [
        "Roman emperor from AD 54 until his death. The historian Tacitus writes that he blamed Christians for the Great Fire of Rome in 64 and had many of them killed.",
      ],
    },
    picture: {
      src: "/people/nero.webp",
      alt: "A marble head of Nero",
      credit: "Head from a giant statue, after AD 64",
      source:
        "https://commons.wikimedia.org/wiki/File:Nero_Glyptothek_Munich_321.jpg",
      rights: "Public domain",
    },
    sources: allOf("Nero"),
  },
  {
    name: "Charlie Kirk",
    aliases: [],
    years: "1993–2025",
    about: {
      text: [
        "American conservative activist and broadcaster who co-founded the student organisation Turning Point USA in 2012. He was assassinated while speaking at a university in Utah.",
      ],
    },
    picture: {
      src: "/people/charlie-kirk.webp",
      alt: "Charlie Kirk at a rally in Arizona",
      credit: "Photo: Gage Skidmore, 2024",
      source:
        "https://commons.wikimedia.org/wiki/File:Charlie_Kirk_(53952923573)_(headshot_cropped).jpg",
      rights: "CC BY-SA 2.0",
    },
    sources: allOf("Charlie_Kirk"),
  },
  {
    name: "Jean-Jacques Rousseau",
    aliases: ["Rousseau"],
    years: "1712–1778",
    about: {
      text: [
        "Genevan philosopher, writer and composer whose political thought influenced the Enlightenment and the French Revolution.",
      ],
    },
    picture: {
      src: "/people/jean-jacques-rousseau.webp",
      alt: "Rousseau in a grey wig and brown coat",
      credit: "Maurice Quentin de La Tour, 1753",
      source:
        "https://commons.wikimedia.org/wiki/File:Maurice_Quentin_de_La_Tour_-_Portrait_of_Jean-Jacques_Rousseau_-_adjusted.jpg",
      rights: "Public domain",
    },
    sources: allOf("Jean-Jacques_Rousseau"),
  },
  {
    name: "Donald McGavran",
    aliases: ["McGavran", "Donald A. McGavran"],
    years: "1897–1990",
    about: {
      text: [
        "Missionary to India and missiologist, and founding dean of the School of World Mission at Fuller Theological Seminary in California. His homogeneous unit principle holds that people are likelier to become Christians together with others like themselves.",
      ],
    },
    sources: allOf("Donald_McGavran"),
  },
  {
    name: "Tim LaHaye",
    aliases: ["LaHaye"],
    years: "1926–2016",
    about: {
      text: [
        "American Baptist minister and author of more than 85 books. With Jerry B. Jenkins he wrote ",
        { em: "Left Behind" },
        ", a series of novels about the end times.",
      ],
    },
    sources: allOf("Tim_LaHaye"),
  },
  {
    name: "Cornelius Van Til",
    aliases: ["Van Til"],
    years: "1895–1987",
    about: {
      text: [
        "Dutch-American Reformed theologian who taught at Westminster Theological Seminary for 43 years. He is credited with originating modern presuppositional apologetics.",
      ],
    },
    picture: {
      src: "/people/cornelius-van-til.webp",
      alt: "Cornelius Van Til reading at a lectern",
      credit:
        "Photo from The Works of Cornelius Van Til, 1895–1987 (CD-ROM, 1997)",
      source: "https://commons.wikimedia.org/wiki/File:Cornelius_Van_Til.jpg",
      rights: "Free use",
    },
    sources: allOf("Cornelius_Van_Til"),
  },
  {
    name: "Justin Martyr",
    aliases: ["Justin the Philosopher"],
    years: "died c. AD 165",
    about: {
      text: [
        "Early Christian apologist and philosopher. His ",
        { em: "First Apology" },
        " asked the Roman emperor to stop persecuting the church, and he died a martyr in Rome.",
      ],
    },
    picture: {
      src: "/people/justin-martyr.webp",
      alt: "A painted icon of Justin Martyr with a gold halo",
      credit: "Theophanes the Cretan, 1545–46",
      source:
        "https://commons.wikimedia.org/wiki/File:Saint_Justin_Martyr_by_Theophanes_the_Cretan.jpg",
      rights: "Public domain",
    },
    sources: allOf("Justin_Martyr"),
  },
  {
    name: "Irenaeus",
    aliases: ["Irenaeus of Lyon", "Irenaeus of Lyons"],
    years: "2nd century",
    about: {
      text: [
        "Church Father and Bishop of Lyon, in what is now France. He wrote ",
        { em: "Against Heresies" },
        " to refute the teachings of the Gnostics.",
      ],
    },
    picture: {
      src: "/people/irenaeus.webp",
      alt: "Irenaeus in stained glass, bearded, with a halo",
      credit: "Window by Lucien Bégule, 1901",
      source:
        "https://commons.wikimedia.org/wiki/File:Saint_irenee_saint_irenee.jpg",
      rights: "Public domain",
    },
    sources: allOf("Irenaeus"),
  },
  {
    name: "Tertullian",
    aliases: [],
    years: "c. 155–c. 220",
    about: {
      text: [
        "Christian writer from Carthage in Roman Africa, and the first to leave a large body of Christian writing in Latin. He wrote to defend the faith and to oppose what he saw as heresy.",
      ],
    },
    picture: {
      src: "/people/tertullian.webp",
      alt: "An engraving of Tertullian, bearded, in a head wrap",
      credit: "From a book by André Thevet, 1584",
      source: "https://commons.wikimedia.org/wiki/File:Tertullian2.png",
      rights: "Public domain",
    },
    sources: allOf("Tertullian"),
  },
  {
    name: "Augustine of Hippo",
    aliases: ["Augustine", "Saint Augustine", "St. Augustine"],
    years: "354–430",
    about: {
      text: [
        "Church Father and bishop of Hippo in Roman North Africa, whose books include ",
        { em: "Confessions" },
        " and ",
        { em: "The City of God" },
        ". He is widely counted among the most influential thinkers of the Western church.",
      ],
    },
    picture: {
      src: "/people/augustine-of-hippo.webp",
      alt: "Augustine in a gold robe, looking up",
      credit: "Philippe de Champaigne, c. 1645–50",
      source:
        "https://commons.wikimedia.org/wiki/File:Saint_Augustine_by_Philippe_de_Champaigne.jpg",
      rights: "Public domain",
    },
    sources: allOf("Augustine_of_Hippo"),
  },
  {
    name: "Fanny Crosby",
    aliases: ["Fanny J. Crosby"],
    years: "1820–1915",
    about: {
      text: [
        'American poet and mission worker, blind from infancy, who wrote more than 8,000 hymns and gospel songs. "Blessed Assurance" is one of hers.',
      ],
    },
    picture: {
      src: "/people/fanny-crosby.webp",
      alt: "Fanny Crosby in dark glasses and a lace cap",
      credit: "Photographer unknown, before 1915",
      source: "https://commons.wikimedia.org/wiki/File:Fanny_Crosby.jpg",
      rights: "Public domain",
    },
    sources: allOf("Fanny_Crosby"),
  },
  {
    name: "Robertson McQuilkin",
    aliases: ["McQuilkin", "J. Robertson McQuilkin"],
    years: "1927–2016",
    about: {
      text: [
        "American missionary to Japan, then president of what is now Columbia International University from 1968 to 1990. He stepped down to care for his wife, Muriel, who had Alzheimer's disease, and wrote about it in ",
        { em: "A Promise Kept" },
        ".",
      ],
    },
    sources: [
      {
        url: "https://www.christianitytoday.com/2016/06/died-robertson-mcquilkin-columbia-president-alzheimers-ciu/",
        supports: "his death, his posts, his wife's illness and the book",
      },
      {
        url: "https://www.dignitymemorial.com/obituaries/columbia-sc/john-mcquilkin-6953717",
        supports: "the year he was born",
      },
    ],
  },
  {
    name: "Rob Bell",
    aliases: [],
    years: "born 1970",
    about: {
      text: [
        "American author and speaker who founded Mars Hill Bible Church in Michigan and was its pastor until 2012. Critics of his 2011 book ",
        { em: "Love Wins" },
        ", including the pastor Kevin DeYoung, say it denies that hell lasts for ever.",
      ],
    },
    picture: {
      src: "/people/rob-bell.webp",
      alt: "Rob Bell on stage in front of a whiteboard",
      credit: "Photo: Aunger67, 2016",
      source: "https://commons.wikimedia.org/wiki/File:Bell_EIS_Tour.jpg",
      rights: "CC BY-SA 4.0",
    },
    sources: [
      {
        url: wikipedia("Rob_Bell"),
        supports: "the year he was born, the church and the book",
      },
      {
        url: "https://www.thegospelcoalition.org/blogs/kevin-deyoung/rob-bell-love-wins-review/",
        supports: "DeYoung's criticism",
      },
    ],
  },
  {
    name: "Plato",
    aliases: [],
    years: "c. 428–c. 348 BC",
    about: {
      text: [
        "Greek philosopher who founded the Academy, his school in Athens, and wrote in the form of dialogues. He is often called the foundational thinker of Western philosophy.",
      ],
    },
    picture: {
      src: "/people/plato.webp",
      alt: "A marble head of Plato, bearded",
      credit: "Roman copy of a portrait by Silanion, c. 370 BC",
      source:
        "https://commons.wikimedia.org/wiki/File:Plato_Silanion_Musei_Capitolini_MC1377.png",
      rights: "Public domain",
    },
    sources: allOf("Plato"),
  },
  {
    name: "Aristotle",
    aliases: [],
    years: "384–322 BC",
    about: {
      text: [
        "Greek philosopher who studied at Plato's Academy, then founded a school of his own in Athens, the Lyceum. He wrote on nearly everything, from logic and ethics to politics and animals.",
      ],
    },
    picture: {
      src: "/people/aristotle.webp",
      alt: "A marble bust of Aristotle, bearded",
      credit: "Roman copy of a bronze by Lysippos, 330 BC",
      source:
        "https://commons.wikimedia.org/wiki/File:Aristotle_Altemps_Inv8575.jpg",
      rights: "Public domain",
    },
    sources: allOf("Aristotle"),
  },
  {
    name: "Iain H. Murray",
    aliases: ["Iain Murray"],
    years: "born 1931",
    about: {
      text: [
        "British pastor and author who co-founded the Reformed publisher the Banner of Truth Trust in 1957. His ",
        { em: "Revival and Revivalism" },
        " is a history of American evangelicalism from 1750.",
      ],
    },
    picture: {
      src: "/people/iain-h-murray.webp",
      alt: "Iain Murray speaking at a conference",
      credit: "Photo: Bob Ashcraft, 2009",
      source:
        "https://commons.wikimedia.org/wiki/File:Iain_Murray_2009-05-30.JPG",
      rights: "CC BY-SA 4.0",
    },
    sources: allOf("Iain_Murray_(author)"),
  },
  {
    name: "Martin Luther",
    aliases: ["Luther"],
    years: "1483–1546",
    about: {
      text: [
        "German priest, professor and former friar whose protest against the sale of indulgences in 1517 began the Protestant Reformation. He also translated the Bible into German.",
      ],
    },
    picture: {
      src: "/people/martin-luther.webp",
      alt: "Martin Luther in a black cap and gown",
      credit: "Lucas Cranach the Elder, 1528",
      source:
        "https://commons.wikimedia.org/wiki/File:Lucas_Cranach_d.%C3%84._-_Martin_Luther,_1528_(Veste_Coburg).jpg",
      rights: "Public domain",
    },
    sources: allOf("Martin_Luther"),
  },
  {
    name: "John Calvin",
    aliases: ["Calvin"],
    years: "1509–1564",
    about: {
      text: [
        "French theologian and pastor who was a leader of the Reformation in Geneva. His ",
        { em: "Institutes of the Christian Religion" },
        " set out the teaching later called Calvinism.",
      ],
    },
    picture: {
      src: "/people/john-calvin.webp",
      alt: "John Calvin in a black cap, with a long beard",
      credit: "French, artist unknown, c. 1550",
      source:
        "https://commons.wikimedia.org/wiki/File:John_Calvin_Museum_Catharijneconvent_RMCC_s84_cropped.png",
      rights: "Public domain",
    },
    sources: allOf("John_Calvin"),
  },
  {
    name: "Huldrych Zwingli",
    aliases: ["Zwingli", "Ulrich Zwingli"],
    years: "1484–1531",
    about: {
      text: [
        "Swiss theologian who led the Reformation in Zurich, where he began preaching straight through the Gospel of Matthew in 1519. He died in battle.",
      ],
    },
    picture: {
      src: "/people/huldrych-zwingli.webp",
      alt: "Zwingli in profile, in a wide black cap",
      credit: "Hans Asper, 1531",
      source: "https://commons.wikimedia.org/wiki/File:Ulrich-Zwingli-1.jpg",
      rights: "Public domain",
    },
    sources: allOf("Huldrych_Zwingli"),
  },
  {
    name: "Wayne Grudem",
    aliases: ["Grudem", "Wayne A. Grudem"],
    years: "born 1948",
    about: {
      text: [
        "American theologian and New Testament scholar who taught at Trinity Evangelical Divinity School and Phoenix Seminary. He is known for his widely used ",
        { em: "Systematic Theology" },
        ".",
      ],
    },
    picture: {
      src: "/people/wayne-grudem.webp",
      alt: "Wayne Grudem smiling at the camera",
      credit: "Photo: Wayne Grudem, 2014",
      source:
        "https://commons.wikimedia.org/wiki/File:Wayne_Grudem_Photo_2014.jpg",
      rights: "CC BY-SA 3.0",
    },
    sources: allOf("Wayne_Grudem"),
  },
  {
    name: "John Frame",
    aliases: ["John M. Frame"],
    years: "born 1939",
    about: {
      text: [
        "American theologian and philosopher who taught at Westminster and Reformed theological seminaries. He is known for his work on ethics, systematic theology and the thought of Cornelius Van Til.",
      ],
    },
    picture: {
      src: "/people/john-frame.webp",
      alt: "John Frame smiling at the camera",
      credit: "Photo: John Frame",
      source: "https://commons.wikimedia.org/wiki/File:John_Frame.jpg",
      rights: "CC BY-SA 3.0",
    },
    sources: allOf("John_Frame_(theologian)"),
  },
  {
    name: "Herman Bavinck",
    aliases: ["Bavinck"],
    years: "1854–1921",
    about: {
      text: [
        "Dutch Calvinist theologian who taught at Kampen and then at the Free University in Amsterdam. His best-known work is ",
        { em: "Reformed Dogmatics" },
        ".",
      ],
    },
    picture: {
      src: "/people/herman-bavinck.webp",
      alt: "Herman Bavinck in a dark suit, bearded",
      credit: "Photo: Atelier Prinses",
      source: "https://commons.wikimedia.org/wiki/File:HermanBavinckBig.jpg",
      rights: "Public domain",
    },
    sources: allOf("Herman_Bavinck"),
  },
  {
    name: "Matthew Yglesias",
    aliases: ["Matt Yglesias", "Yglesias"],
    years: "born 1981",
    about: {
      text: [
        "American journalist and blogger who writes about economics and politics. He co-founded the news website Vox in 2014.",
      ],
    },
    picture: {
      src: "/people/matthew-yglesias.webp",
      alt: "Matthew Yglesias in front of a bookcase",
      credit: "Photo: Matthew Yglesias, 2008",
      source:
        "https://commons.wikimedia.org/wiki/File:Matthew_Yglesias_cropped.jpg",
      rights: "CC BY-SA 2.0",
    },
    sources: allOf("Matthew_Yglesias"),
  },
  {
    name: "Kevin DeYoung",
    aliases: ["DeYoung"],
    years: "born 1977",
    about: {
      text: [
        "American Reformed theologian and author, and senior pastor of Christ Covenant Church in Matthews, North Carolina.",
      ],
    },
    picture: {
      src: "/people/kevin-deyoung.webp",
      alt: "Kevin DeYoung speaking at a conference",
      credit: "Photo: Joe Carter, 2017",
      source:
        "https://commons.wikimedia.org/wiki/File:Kevin_DeYoung_TGC17_(cropped).jpg",
      rights: "CC BY 2.0",
    },
    sources: allOf("Kevin_DeYoung"),
  },
  {
    name: "Thomas Aquinas",
    aliases: ["Aquinas", "Saint Thomas Aquinas", "St. Thomas Aquinas"],
    years: "c. 1225–1274",
    about: {
      text: [
        "Italian Dominican friar, theologian and philosopher, and one of the most influential thinkers in Catholic theology. He wrote the ",
        { em: "Summa Theologiae" },
        ".",
      ],
    },
    picture: {
      src: "/people/thomas-aquinas.webp",
      alt: "Thomas Aquinas in a black friar's cloak, with a halo",
      credit: "Carlo Crivelli, 1476",
      source:
        "https://commons.wikimedia.org/wiki/File:St-thomas-aquinasFXD.jpg",
      rights: "Public domain",
    },
    sources: allOf("Thomas_Aquinas"),
  },
] as const satisfies readonly Person[];
