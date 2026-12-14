/**
 * @jest-environment node
 */
import { fetchWithTimeout } from "@/lib/download";
import { fakeFetch, madeUpResponse } from "../../fake-fetch";

afterEach(() => jest.restoreAllMocks());

describe("fetchWithTimeout", () => {
  // The feed check's read of the live manifest asks for no cache (#346).
  it("passes what the caller asks for on to the network, with a timeout", async () => {
    // Made up: any answer, to see what was asked for.
    const spy = fakeFetch(() => madeUpResponse("{}"));
    await fetchWithTimeout("https://example.com/x", { cache: "no-store" });
    const [[url, init]] = spy.mock.calls;
    expect(url).toBe("https://example.com/x");
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
});
