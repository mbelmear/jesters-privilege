import type { Copy } from "@/lib/content";

/** The line beside each piece of an Episode's page that AI wrote. */
export function AiNote({ copy }: { copy: Copy }) {
  return <p className="text-sm text-muted-foreground">{copy.text}</p>;
}
