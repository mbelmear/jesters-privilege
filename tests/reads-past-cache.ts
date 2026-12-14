// Holds the `reads` addresses a reader of the live build manifest asked for
// to ones that read past any cache: each the manifest's with a query, no two
// alike, since a cache can hold the plain address's previous deploy for
// minutes after one (#346).
export function expectReadsPastCache(addresses: string[], reads: number): void {
  expect(addresses).toHaveLength(reads);
  for (const address of addresses) {
    expect(address).toMatch(
      /^https:\/\/jestersprivilegepodcast\.com\/build-manifest\.json\?.+/
    );
  }
  expect(new Set(addresses).size).toBe(addresses.length);
}
