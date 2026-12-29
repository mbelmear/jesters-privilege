// "Recap, Show notes and Chapters".
export function joined(words: readonly string[], joiner: "and" | "or"): string {
  const last = words.at(-1) ?? "";
  return words.length < 2
    ? last
    : `${words.slice(0, -1).join(", ")} ${joiner} ${last}`;
}
