import { describe, expect, it } from "vitest";
import { biggestLoss, deltaText, plottable, scaleFor } from "./chart-scale";

describe("scaleFor", () => {
  it("gives round values that cover the data", () => {
    expect(scaleFor([0.4, 1.7])).toEqual({ min: 0, max: 2, ticks: [0, 1, 2] });
    expect(scaleFor([12, 87])).toEqual({ min: 0, max: 100, ticks: [0, 50, 100] });
    expect(scaleFor([0.03])).toMatchObject({ min: 0, max: 0.03 });
  });

  it("goes below zero for a loss", () => {
    const scale = scaleFor([297, -40]);
    expect(scale.min).toBeLessThanOrEqual(-40);
    expect(scale.max).toBeGreaterThanOrEqual(297);
    expect(scale.ticks).toContain(0);
  });

  it("whole numbers never get half a step", () => {
    expect(scaleFor([1], true).ticks).toEqual([0, 1]);
    expect(scaleFor([3], true).ticks.every(Number.isInteger)).toBe(true);
  });

  it("has a scale when everything is zero", () => {
    expect(scaleFor([0, 0]).max).toBeGreaterThan(0);
  });
});

describe("plottable", () => {
  it("asks for two periods with something in them", () => {
    expect(plottable([0, 0, 5])).toBe(false);
    expect(plottable([null, 3, null])).toBe(false);
    expect(plottable([1, 0, 5])).toBe(true);
    expect(plottable([-1, 5])).toBe(true);
  });
});

describe("biggestLoss", () => {
  it("is the step where the largest share gives up", () => {
    expect(biggestLoss([100, 90, 30, 20])).toBe(2);
    expect(biggestLoss([4, 4, 4])).toBeNull();
    expect(biggestLoss([0, 0])).toBeNull();
    expect(biggestLoss([5, 0, 0])).toBe(1);
  });
});

describe("deltaText", () => {
  const usd = (value: number) => `US$ ${value}`;
  it("says how much, against what and until when", () => {
    expect(deltaText(6, 4, usd, "20/11")).toBe("50% a mais que até 20/11 (US$ 4)");
    expect(deltaText(3, 4, usd, "20/11")).toBe("25% a menos que até 20/11 (US$ 4)");
    expect(deltaText(4, 4, usd, "20/11")).toBe("Igual a até 20/11 (US$ 4)");
  });
  it("gives no share when there is no base for one", () => {
    expect(deltaText(6, 0, usd, "20/11")).toBe("Até 20/11 era US$ 0");
    expect(deltaText(6, -4, usd, "20/11")).toBe("Até 20/11 era US$ -4");
    expect(deltaText(6, null, usd, "20/11")).toBe("Sem comparação: falta o mês anterior");
    expect(deltaText(null, 4, usd, "20/11")).toBeNull();
  });
});
