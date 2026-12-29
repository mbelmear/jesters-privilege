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
//   criticism credited to whoever makes it, never in the site's own voice.
// - `sources` holds a page for every fact. All were read on 2026-12-29.
// - `meansSomeoneElse` names an Episode, by feed GUID, where one of their names
//   is someone else's, such as a friend called Calvin.
// - No church the Jesters belong to is named (docs/spec.md, About), nor another
//   that shares its name.

const wikipedia = (page: string) =>
  ({
    href: `https://en.wikipedia.org/wiki/${page}`,
    site: "Wikipedia",
  }) as const;

// A person whose facts all come from the page their card links to.
const allOf = (page: string) =>
  [
    { url: wikipedia(page).href, supports: "the dates and every fact" },
  ] as const;

export const people = [
  {
    name: "John Piper",
    aliases: ["Piper"],
    years: "born 1946",
    about: {
      text: [
        "American theologian and author who was a pastor of Bethlehem Baptist Church in Minneapolis for 33 years. He founded the ministry Desiring God, named after his book of 1986.",
      ],
      draft: true,
    },
    link: wikipedia("John_Piper_(theologian)"),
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
      draft: true,
    },
    link: wikipedia("John_MacArthur_(American_pastor)"),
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
      draft: true,
    },
    link: wikipedia("Mark_Driscoll"),
    sources: [
      {
        url: wikipedia("Mark_Driscoll").href,
        supports: "the year he was born, and co-founding Mars Hill Church",
      },
      {
        url: "https://www.christianitytoday.com/2014/10/mark-driscoll-resigns-from-mars-hill",
        supports: "the investigation, what it found, and his resignation",
      },
      {
        url: wikipedia("Mars_Hill_Church").href,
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
      draft: true,
    },
    link: wikipedia("Tim_Keller_(pastor)"),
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
      draft: true,
    },
    link: wikipedia("Steven_Furtick"),
    sources: [
      {
        url: wikipedia("Steven_Furtick").href,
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
      draft: true,
    },
    link: wikipedia("Tullian_Tchividjian"),
    sources: [
      {
        url: wikipedia("Tullian_Tchividjian").href,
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
      draft: true,
    },
    link: wikipedia("Martyn_Lloyd-Jones"),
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
      draft: true,
    },
    link: wikipedia("Joel_Osteen"),
    sources: [
      {
        url: wikipedia("Joel_Osteen").href,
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
      draft: true,
    },
    link: {
      href: "https://www.sbts.edu/faculty/greg-wills/",
      site: "Southern Seminary",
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
      draft: true,
    },
    link: wikipedia("Billy_Graham"),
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
      draft: true,
    },
    link: wikipedia("Tom_Holland_(author)"),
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
      draft: true,
    },
    link: wikipedia("John_Chrysostom"),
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
      draft: true,
    },
    link: wikipedia("Nero"),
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
      draft: true,
    },
    link: wikipedia("Charlie_Kirk"),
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
      draft: true,
    },
    link: wikipedia("Jean-Jacques_Rousseau"),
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
      draft: true,
    },
    link: wikipedia("Donald_McGavran"),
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
      draft: true,
    },
    link: wikipedia("Tim_LaHaye"),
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
      draft: true,
    },
    link: wikipedia("Cornelius_Van_Til"),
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
      draft: true,
    },
    link: wikipedia("Justin_Martyr"),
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
      draft: true,
    },
    link: wikipedia("Irenaeus"),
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
      draft: true,
    },
    link: wikipedia("Tertullian"),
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
      draft: true,
    },
    link: wikipedia("Augustine_of_Hippo"),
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
      draft: true,
    },
    link: wikipedia("Fanny_Crosby"),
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
      draft: true,
    },
    link: {
      href: "https://www.christianitytoday.com/2016/06/died-robertson-mcquilkin-columbia-president-alzheimers-ciu/",
      site: "Christianity Today",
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
      draft: true,
    },
    link: wikipedia("Rob_Bell"),
    sources: [
      {
        url: wikipedia("Rob_Bell").href,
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
      draft: true,
    },
    link: wikipedia("Plato"),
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
      draft: true,
    },
    link: wikipedia("Aristotle"),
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
      draft: true,
    },
    link: wikipedia("Iain_Murray_(author)"),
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
      draft: true,
    },
    link: wikipedia("Martin_Luther"),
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
      draft: true,
    },
    link: wikipedia("John_Calvin"),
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
      draft: true,
    },
    link: wikipedia("Huldrych_Zwingli"),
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
      draft: true,
    },
    link: wikipedia("Wayne_Grudem"),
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
      draft: true,
    },
    link: wikipedia("John_Frame_(theologian)"),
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
      draft: true,
    },
    link: wikipedia("Herman_Bavinck"),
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
      draft: true,
    },
    link: wikipedia("Matthew_Yglesias"),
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
      draft: true,
    },
    link: wikipedia("Kevin_DeYoung"),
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
      draft: true,
    },
    link: wikipedia("Thomas_Aquinas"),
    sources: allOf("Thomas_Aquinas"),
  },
] as const satisfies readonly Person[];
