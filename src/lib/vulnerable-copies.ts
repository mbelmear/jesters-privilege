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
 * The packages the head locks a version of that the base doesn't, new ones
 * included. A copy that only moves within node_modules isn't an update.
 */
export function updatedPackages(base: string, head: string): string[] {
  const id = ({ name, version }: LockedCopy) => `${name}@${version}`;
  const before = new Set(lockedCopies(base, "base").map(id));
  const updated = lockedCopies(head, "head").filter(
    (copy) => !before.has(id(copy))
  );
  return [...new Set(updated.map((copy) => copy.name))];
}

// Each vulnerable path with its package's own advisories. `via` holds an
// advisory as an object, and as a bare name a dependency that has one; a
// package with only names is vulnerable through those, which have entries of
// their own.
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
        if (!isRecord(via) || typeof via.url !== "string") {
          throw new Error(`npm audit gives an advisory on ${name} no url.`);
        }
        return via.url;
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

/** The head's copies of the `updated` packages that `npm audit` finds vulnerable. */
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
