import { fakeFetch, madeUpResponse } from "../fake-fetch";

// Under Jest's default jsdom environment there is no fetch to fake, and
// jest.spyOn's own error doesn't say why (#348).
describe("fakeFetch", () => {
  it("names the test environment to use when there is no fetch", () => {
    expect(() => fakeFetch(() => madeUpResponse(""))).toThrow(
      "fakeFetch needs `@jest-environment node` at the top of the test file"
    );
  });
});
