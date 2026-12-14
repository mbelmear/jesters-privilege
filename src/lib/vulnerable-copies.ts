// Which vulnerable copies a pull request leaves of the packages it updates,
// from package-lock.json on its base and its head and `npm audit --json` on the
// head (scripts/vulnerable-copies.ts). #313 moved three nested copies of
// minimatch to the fixed version, left a fourth, and passed CI.

type LockedCopy = { path: string; name: string; version: string };
export type VulnerableCopy = LockedCopy & { advisories: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function lockedCopies(lockfile: string, side: string): LockedCopy[] {
  const parsed: unknown = JSON.parse(lockfile);
  if (!isRecord(parsed) || !isRecord(parsed.packages)) {
    throw new Error(`The ${side}'s lockfile has no packages.`);
  }
  const packages: [string, unknown][] = Object.entries(parsed.packages);
  return packages.flatMap(([path, entry]) => {
    if (!isRecord(entry)) {
      throw new Error(`The ${side}'s lockfile can't be read at ${path}.`);
    }
    // The project itself is at "", and a link has no version.
    if (!path || typeof entry.version !== "string") return [];
    const name =
      typeof entry.name === "string"
        ? entry.name
        : path.slice(
            path.lastIndexOf("node_modules/") + "node_modules/".length
          );
    return [{ path, name, version: entry.version }];
  });
}

/**
 * The packages the head locks more copies of some version of than the base
 * does, new packages included. Counting copies tells one moved to a version
 * already elsewhere in the lockfile, an update, from one that only moved
 * within node_modules. A copy that goes isn't counted, or a pull request that
 * drops a dependency would answer for the copies others still need.
 */
export function updatedPackages(base: string, head: string): string[] {
  const id = ({ name, version }: LockedCopy) => `${name}@${version}`;
  const unmatched = new Map<string, number>();
  for (const copy of lockedCopies(base, "base")) {
    unmatched.set(id(copy), (unmatched.get(id(copy)) ?? 0) + 1);
  }
  const updated = new Set<string>();
  for (const copy of lockedCopies(head, "head")) {
    const left = unmatched.get(id(copy)) ?? 0;
    if (left === 0) updated.add(copy.name);
    else unmatched.set(id(copy), left - 1);
  }
  return [...updated];
}

// Each vulnerable path with its package's own advisories. `via` holds an
// advisory as an object, and as a bare name a dependency that has one; a
// package with only names is vulnerable through those, which have entries of
// their own. npm lists both kinds of copy under one entry, so a path here can
// be outside the advisory's range; the range is given so a reader can tell.
function auditedPaths(audit: string): Map<string, string[]> {
  const parsed: unknown = JSON.parse(audit);
  if (!isRecord(parsed) || !isRecord(parsed.vulnerabilities)) {
    throw new Error(`npm audit gave no vulnerabilities list:\n${audit}`);
  }
  const paths = new Map<string, string[]>();
  const entries: [string, unknown][] = Object.entries(parsed.vulnerabilities);
  for (const [name, entry] of entries) {
    if (
      !isRecord(entry) ||
      !Array.isArray(entry.via) ||
      !Array.isArray(entry.nodes)
    ) {
      throw new Error(`npm audit's entry for ${name} can't be read.`);
    }
    const advisories = entry.via
      .filter((via) => typeof via !== "string")
      .map((via) => {
        if (
          !isRecord(via) ||
          typeof via.url !== "string" ||
          typeof via.range !== "string"
        ) {
          throw new Error(
            `npm audit gives an advisory on ${name} no url or range.`
          );
        }
        return `${via.url} (affects ${via.range})`;
      });
    if (advisories.length === 0) continue;
    for (const node of entry.nodes) {
      if (typeof node !== "string") {
        throw new Error(`npm audit gives ${name} a path that isn't text.`);
      }
      paths.set(node, advisories);
    }
  }
  return paths;
}

/**
 * The head's copies of the `updated` packages that `npm audit` finds
 * vulnerable.
 */
export function vulnerableCopies(
  updated: string[],
  head: string,
  audit: string
): VulnerableCopy[] {
  const copies = new Map(
    lockedCopies(head, "head").map((copy) => [copy.path, copy])
  );
  return [...auditedPaths(audit)].flatMap(([path, advisories]) => {
    const copy = copies.get(path);
    if (!copy) {
      throw new Error(`npm audit names ${path}, which the lockfile lacks.`);
    }
    return updated.includes(copy.name) ? [{ ...copy, advisories }] : [];
  });
}
