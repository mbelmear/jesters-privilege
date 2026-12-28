import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Patterns for literal colors and fonts that should be design tokens.
// A 3- or 4-digit hex needs a letter so "#123" (an issue or Episode number)
// passes; `&#039;` entities and in-page `href="#feed"` anchors pass too.
const HEX_COLOR =
  "(?<!&)#(?:(?=[0-9]*[a-fA-F])[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b";
const COLOR_FUNCTION = "\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(";
// Tailwind `font-['Gloock']` / `font-[Gloock]`, but not weights (`font-[600]`)
// or tokens (`font-[var(--font-display)]`).
const ARBITRARY_FONT = "\\bfont-\\[(?!var\\()(?![0-9])";
// Tailwind's built-in palette (`bg-black/10`, `text-red-500`): generated code
// such as shadcn's arrives with it. No token is named after a palette color.
const PALETTE_COLOR =
  "\\b(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|shadow|decoration|divide|placeholder|caret|accent)-(?:black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-(?:50|[1-9]00|950))?(?![\\w-])";
// Logo orange (`brand`) fails AA as text on parchment; text takes
// `text-brand-display` (large) or `text-brand-ink` (small).
const BRAND_TEXT = "\\btext-brand(?![\\w-])";

// One no-restricted-syntax entry per string form a pattern can hide in.
// Anchor links are skipped: `#feed` there is a fragment, not a color.
const inStrings = (pattern, message) =>
  [
    `Literal[value=/${pattern}/]:not(JSXAttribute[name.name='href'] > Literal)`,
    `TemplateElement[value.raw=/${pattern}/]`,
  ].map((selector) => ({ selector, message }));

// The timing method for a browser test of motion, which messages point at.
const readEveryFrame =
  "Inside evaluate, read the element as it mounts and every frame until it first moves (docs/testing.md, Browser tests (Playwright)).";
// A statement that only waits one rendered frame: await new Promise(f), where
// f is requestAnimationFrame, window.requestAnimationFrame, or an arrow that
// calls it, (r) => requestAnimationFrame(r).
const awaitsAFrame =
  "ExpressionStatement[expression.type='AwaitExpression'][expression.argument.type='NewExpression'][expression.argument.callee.name='Promise']:matches([expression.argument.arguments.0.name='requestAnimationFrame'], [expression.argument.arguments.0.property.name='requestAnimationFrame'], [expression.argument.arguments.0.body.callee.name='requestAnimationFrame'])";
// A loop whose condition only counts: a counter against a number or a
// variable (i < 5, i < frames, with an update), n--, or n-- > 0. A condition
// that reads the page (el.x === start, i < 60 && el.offsetWidth === 0) isn't.
const countedLoop =
  ":matches(ForStatement[update][test.type='BinaryExpression'][test.operator=/^[<>]=?$/][test.left.type='Identifier']:matches([test.right.type='Literal'], [test.right.type='Identifier']), :matches(WhileStatement, DoWhileStatement):matches([test.type='UpdateExpression'], [test.type='BinaryExpression'][test.left.type='UpdateExpression']))";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Type-aware rules: no `any` reaches our code, even from a library
  // (`JSON.parse`, `res.json()`). Narrow outside data from `unknown` instead.
  {
    files: ["**/*.{ts,tsx,mts}"],
    languageOptions: {
      parserOptions: { projectService: true },
    },
    rules: {
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      // A promise's failure is handled or returned, never dropped: `void` on
      // a promise hides its rejection, as a lock-screen play once did (#15).
      "@typescript-eslint/no-floating-promises": [
        "error",
        { ignoreVoid: false },
      ],
      // Only `as const`. Tests may assert to build partial fixtures.
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
    },
  },
  // An invisible character (a byte order mark, a no-break space) in a string
  // or regex changes what code matches with nothing to see in review; write it
  // as an escape such as `\uFEFF` (#16).
  {
    rules: {
      "no-irregular-whitespace": [
        "error",
        { skipStrings: false, skipRegExps: false, skipTemplates: false },
      ],
    },
  },
  // Imports in three groups: packages, then `@/` aliases, then relative
  // paths; `npx eslint --fix <file>` sorts them. Review once had to ask (#51).
  {
    settings: { "import/internal-regex": "^@/" },
    rules: {
      "import/order": [
        "error",
        {
          groups: [
            "builtin",
            "external",
            "internal",
            ["parent", "sibling", "index"],
          ],
        },
      ],
    },
  },
  // Colors and fonts come from the design tokens in `src/app/globals.css`, so
  // dark mode and a rebrand stay one-file changes. Applies to everything in
  // `src/`.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...inStrings(
          HEX_COLOR,
          "Literal hex color. Use a color token from src/app/globals.css (its utility class or var(--color-…))."
        ),
        ...inStrings(
          COLOR_FUNCTION,
          "Literal color function. Use a color token from src/app/globals.css."
        ),
        ...inStrings(
          PALETTE_COLOR,
          "Tailwind palette color. Use a color token from src/app/globals.css (bg-background, text-foreground, bg-scrim, …)."
        ),
        ...inStrings(
          BRAND_TEXT,
          "Logo orange is for ornament and fills. For orange text use text-brand-display (large) or text-brand-ink (small)."
        ),
        ...inStrings(
          ARBITRARY_FONT,
          "Literal font family. Use a font token from src/app/globals.css (its font-* utility or var(--font-…))."
        ),
        ...["fontFamily", "font"].flatMap((name) =>
          [`Property[key.name='${name}']`, `Property[key.value='${name}']`].map(
            (selector) => ({
              selector,
              message:
                "Inline font. Use a font token from src/app/globals.css (its font-* utility).",
            })
          )
        ),
      ],
    },
  },
  // Each page renders the one DraftRibbon for everything it shows, the shell
  // included; a ribbon in the layout would stack a second one on top.
  {
    files: ["src/app/layout.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/components/draft-ribbon"],
              message:
                "Pages render the DraftRibbon and pass content.shell to it (CODING_STANDARDS.md, React).",
            },
          ],
        },
      ],
    },
  },
  // The feed module runs sanitize-html as it loads (FEED_NOTES_FOOTER), so a
  // client component that takes any value from it sends the whole library to
  // the browser, as the player bar did for episodePath. Types cost nothing.
  // Direct imports in src/components only: one through another module passes.
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/lib/feed", "**/lib/show-notes", "sanitize-html"],
              allowTypeImports: true,
              message:
                "This could send sanitize-html to the browser. Import only types from here, and put a function a component needs in a module of its own, as src/lib/episode-path.ts is.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["tests/**"],
    rules: {
      "@typescript-eslint/consistent-type-assertions": "off",
    },
  },
  // Every text contains the empty string, so these pass whatever the element
  // holds; a test of absence must be able to fail (CODING_STANDARDS.md). And
  // module isolation, which breaks React.
  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='toHaveTextContent'][arguments.0.value='']",
          message:
            'toHaveTextContent("") always passes. Use toBeEmptyDOMElement() to check that an element is empty.',
        },
        // A hand-built gh failure misses the shape execFileSync throws: #268's
        // lacked `status`, by which the gate knows gh said its own error.
        // Test files only: tests/gh-failed.ts is the one helper that builds it.
        ...[
          ":matches(NewExpression, CallExpression)[callee.name='Error'] Literal[value=/^Command failed:/]",
          ":matches(NewExpression, CallExpression)[callee.name='Error'] TemplateElement[value.raw=/^Command failed:/]",
        ].map((selector) => ({
          selector,
          message:
            "Hand-built execFileSync error. Use ghFailed from tests/gh-failed.ts, which carries status, stderr and stdout as execFileSync's error does.",
        })),
        // A fake gh answer says whether gh printed it or it is made up
        // (CODING_STANDARDS.md): #264's and #263's unlabelled answers took
        // review rounds. fakeGh only takes answers built by recorded() or
        // madeUp(). Test files only: tests/fake-gh.ts is the one place that
        // fakes execFileSync.
        ...[
          // jest.mocked(execFileSync).mockReturnValue(…), (execFileSync as
          // unknown as jest.Mock).mockImplementation(…), their Once forms.
          "CallExpression[callee.property.name=/^mock(Implementation|ReturnValue)/] > MemberExpression.callee Identifier[name='execFileSync']",
          // jest.spyOn(childProcess, "execFileSync")
          "CallExpression[callee.property.name='spyOn'][arguments.1.value='execFileSync']",
          // jest.mock("node:child_process", () => ({ execFileSync: … })) with
          // anything but a bare jest.fn().
          "CallExpression[callee.object.name='jest'][callee.property.name='mock'][arguments.0.value=/child_process$/] Property[key.name='execFileSync'] > :matches(ArrowFunctionExpression, FunctionExpression, CallExpression[arguments.length>0], CallExpression[callee.property.name=/^mock/])",
        ].map((selector) => ({
          selector,
          message:
            "execFileSync faked by hand. Use fakeGh from tests/fake-gh.ts, whose answers each say whether gh printed them (recorded) or they are made up (madeUp).",
        })),
        // A web answer says whether its service gave it or it is made up, as
        // a gh answer does: #412's and #302's unlabelled ones took review
        // rounds. A Response stand-in needs both of these to pass as one
        // (TextResponse, src/lib/download.ts).
        {
          selector:
            "ObjectExpression:has(> Property[key.name='ok']):has(> Property[key.name='statusText'])",
          message:
            "Hand-built fetch answer. Use recordedResponse or madeUpResponse from tests/fake-fetch.ts, which say whether the service gave it, and its response() where a test injects its own fetch.",
        },
        // A fresh module registry loads a second React, so every hook in what
        // it renders fails with "Invalid hook call" (#21).
        {
          selector:
            "CallExpression[callee.object.name='jest'][callee.property.name=/^isolateModules/]",
          message:
            "jest.isolateModules loads a second React, which breaks hooks. To swap what a module returns, jest.mock it around the real one, as tests/unit/app/episodes/page.test.tsx does with getEpisodes.",
        },
      ],
    },
  },
  // A sub-second poll times wall-clock milliseconds, which CI's WebKit can
  // spend rendering no frames at all (#60). A fixed count of frames is too few
  // under load, when Motion can take a few to apply even an instant value
  // (#322). An empty toContainText matches any element, as an empty
  // toHaveTextContent does in Jest.
  {
    files: ["tests/e2e/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='expect'][callee.property.name='poll'] > ObjectExpression > Property:matches([key.name='timeout'], [key.value='timeout'])[value.value<1000]",
          message: `Sub-second expect.poll timeout. Count rendered frames instead. ${readEveryFrame}`,
        },
        // Waiting a fixed count of frames: two waits in a row, or a counted
        // loop that does nothing but wait. A loop that reads the element each
        // frame, in its body or its condition, is the method. These are the
        // common forms; review holds the rest to the method
        // (CODING_STANDARDS.md, Browser tests).
        ...[
          `${awaitsAFrame} + ${awaitsAFrame}`,
          `${countedLoop} > ${awaitsAFrame}.body`,
          `${countedLoop} > BlockStatement.body[body.length=1] > ${awaitsAFrame}`,
        ].map((selector) => ({
          selector,
          message: `Waits a fixed count of frames, too few under load (#322). ${readEveryFrame}`,
        })),
        {
          selector:
            "CallExpression[callee.property.name='toContainText'][arguments.0.value='']",
          message:
            'toContainText("") always passes. Use toBeEmpty() to check that an element is empty.',
        },
      ],
    },
  },
  // Scripts fetch through fetchWithTimeout (src/lib/download.ts), which passes
  // the caller's request options on whole. #348's feed check script wrote its
  // own timeout wrapper, dropped them, and its tests, which fake the injected
  // fetch, never saw cache: "no-store" go missing.
  {
    files: ["scripts/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='AbortSignal'][callee.property.name='timeout']",
          message:
            "A fetch timeout of its own. Pass fetchWithTimeout from src/lib/download.ts, which keeps the request's options (#348).",
        },
      ],
    },
  },
  // A script asks for typed input through scripts/typed-input.ts, which refuses
  // with no keyboard: #368's eval read Claude Code's `!` prefix as "no".
  {
    files: ["scripts/**/*.ts"],
    ignores: ["scripts/typed-input.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:readline", "node:readline/*", "readline"],
              message:
                "Ask through scripts/typed-input.ts, which says so when there's no keyboard (#368).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated test reports:
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    ".lighthouseci/**",
    // Screenshots and any one-off script that takes them:
    ".screenshots/**",
  ]),
]);

export default eslintConfig;
