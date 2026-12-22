import { compareImages, describeDifference } from "@/lib/screenshot-diff";

// A width × height image of one colour, RGBA.
function image(width: number, height: number, rgba = [255, 255, 255, 255]) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return { width, height, data };
}

function paint(
  img: ReturnType<typeof image>,
  x: number,
  y: number,
  rgba = [0, 0, 0, 255]
) {
  img.data.set(rgba, (y * img.width + x) * 4);
}

describe("compareImages", () => {
  it("finds two images of the same pixels the same", () => {
    expect(compareImages(image(4, 3), image(4, 3))).toEqual({ kind: "same" });
  });

  it("bounds every changed pixel in one rectangle", () => {
    const after = image(10, 8);
    paint(after, 2, 3);
    paint(after, 6, 5);
    expect(compareImages(image(10, 8), after)).toEqual({
      kind: "changed",
      region: { x: 2, y: 3, width: 5, height: 3 },
    });
  });

  it("counts a change in transparency alone", () => {
    const after = image(4, 4);
    paint(after, 1, 1, [255, 255, 255, 0]);
    expect(compareImages(image(4, 4), after)).toEqual({
      kind: "changed",
      region: { x: 1, y: 1, width: 1, height: 1 },
    });
  });

  // A full-page shot grows when anything above the fold gets taller.
  it("reports a change of size rather than comparing pixels", () => {
    expect(compareImages(image(4, 3), image(4, 5))).toEqual({
      kind: "resized",
      before: { width: 4, height: 3 },
      after: { width: 4, height: 5 },
    });
  });
});

describe("describeDifference", () => {
  it("names each kind of difference on one line", () => {
    expect(describeDifference("desktop-light.png", { kind: "same" })).toBe(
      "same     desktop-light.png"
    );
    expect(
      describeDifference("desktop-light.png", {
        kind: "changed",
        region: { x: 298, y: 750, width: 236, height: 40 },
      })
    ).toBe("changed  desktop-light.png  236×40 at (298, 750) screen px");
    expect(
      describeDifference("desktop-dark.png", {
        kind: "resized",
        before: { width: 1280, height: 2577 },
        after: { width: 1280, height: 2705 },
      })
    ).toBe("resized  desktop-dark.png  1280×2577 → 1280×2705 screen px");
  });

  // The phone is shot at twice its screen's pixels: #386's comment said the
  // page grew 312 px on the phone, which was 156 on its screen.
  it("measures a phone's shot in the phone's screen pixels", () => {
    expect(
      describeDifference("phone-light.png", {
        kind: "resized",
        before: { width: 780, height: 6924 },
        after: { width: 780, height: 7236 },
      })
    ).toBe("resized  phone-light.png  390×3462 → 390×3618 screen px");
  });

  it("rounds a phone's shot of an odd size to whole screen pixels", () => {
    expect(
      describeDifference("phone-light.png", {
        kind: "resized",
        before: { width: 780, height: 6923 },
        after: { width: 780, height: 7237 },
      })
    ).toBe("resized  phone-light.png  390×3462 → 390×3619 screen px");
  });

  it("keeps every changed pixel of a phone's shot in its rectangle", () => {
    expect(
      describeDifference("phone-dark-clicked-footer.png", {
        kind: "changed",
        region: { x: 297, y: 751, width: 165, height: 21 },
      })
    ).toBe(
      "changed  phone-dark-clicked-footer.png  83×11 at (148, 375) screen px"
    );
  });

  it("refuses a file that names no screenshot size", () => {
    expect(() =>
      describeDifference("tablet-light.png", { kind: "same" })
    ).toThrow(
      'tablet-light.png doesn\'t start with a screenshot size: "phone" or "desktop"'
    );
  });
});
