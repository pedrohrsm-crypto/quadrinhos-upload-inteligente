import { describe, expect, it } from "vitest";
import { estimarPaineisMinimos } from "@/lib/paineis";

describe("estimarPaineisMinimos", () => {
  it.each([
    [0, 1],
    [1, 1],
    [1280, 1],
    [1281, 2],
    [2560, 2],
    [2561, 3],
    [2960, 3],
    [3840, 3],
    [3841, 4],
  ])("altura %i → %i", (altura, esperado) => {
    expect(estimarPaineisMinimos(altura)).toBe(esperado);
  });
});
