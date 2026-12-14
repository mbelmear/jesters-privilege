// package.json and package-lock.json for the throwaway repos the PR gate's
// tests make, which read and compare their versions (#338).

/**
 * package.json and package-lock.json at `version`, cut down to their
 * versions and one dependency, a field a version bump leaves alone. The
 * lockfile's version may differ (`lock`), as when a hand edit missed it, and
 * so may the version it locks the dependency at (`locked`).
 */
export function packageFiles(
  version: string,
  {
    lock = version,
    next = "16.0.0",
    locked = next,
  }: { lock?: string; next?: string; locked?: string } = {}
) {
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  return {
    "package.json": json({
      name: "jesters-privilege",
      version,
      private: true,
      dependencies: { next },
    }),
    "package-lock.json": json({
      name: "jesters-privilege",
      version: lock,
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": {
          name: "jesters-privilege",
          version: lock,
          dependencies: { next },
        },
        "node_modules/next": { version: locked },
      },
    }),
  };
}
