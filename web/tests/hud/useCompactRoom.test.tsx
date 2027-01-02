// @vitest-environment jsdom
//
// Which way round the full map is on a phone (useCompactRoom's `narrow`) for someone with no ID card to measure: the dead and observers.

import { renderHook } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { useCompactRoom } from "../../src/hud/useCompactRoom.ts";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  document.documentElement.style.fontSize = "16px";
});

function narrowAt(width: number, mobile: boolean): boolean {
  const room = document.createElement("div");
  Object.defineProperty(room, "clientWidth", { value: width });
  const { result } = renderHook(() => useCompactRoom({ current: room }, mobile, true, false));
  return result.current.narrow;
}

describe("useCompactRoom without an ID card", () => {
  it("is narrow on a phone, as it is for the living", () => {
    expect(narrowAt(360, true)).toBe(true);
    expect(narrowAt(430, true)).toBe(true);
  });

  it("isn't on a tablet or a desktop", () => {
    expect(narrowAt(800, true)).toBe(false);
    expect(narrowAt(360, false)).toBe(false);
  });
});
