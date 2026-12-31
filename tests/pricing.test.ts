import { test } from "node:test";
import assert from "node:assert/strict";
import { pricing, garmentCost, unit } from "../apps/api/pricing.ts";
test("physical area, sleeve, neck, fabric, method, margin and independent tiers use millimes", () => {
  const r = pricing.parse({
    baseMillimes: [40000, 70000],
    deliveryMillimes: 8500,
    fabricMillimes: { "180": 0, "240": 500, "320": 0, "400": 1500 },
    methodMillimes: { DTF: 0, DTG: 2000 },
    areaMillimes: { DTF: 0, DTG: 10 },
    zoneMillimes: [0, 0, 1000, 1000, 500],
    textRate: 0,
    imageRate: 0,
    layerRounding: 1,
    layerMinimum: 0,
    marginBps: 1000,
    quantityTiers: [{ min: 3, bps: 500 }],
    groupTiers: [{ min: 10, bps: 1000 }],
  });
  const amount = garmentCost(
    r,
    { kind: 1, gsm: 400, method: "DTG" },
    [],
    [2, 3, 4].map((side) => ({
      side,
      spec: { placements: [{ width: 5, height: 2.5 }] },
    })),
  );
  assert.equal(amount, 76375);
  assert.equal(unit(r, amount).toNumber(), 84.013);
  assert.equal(unit(r, amount, 3, 10).toNumber(), 71.831);
  assert(!pricing.safeParse({ ...r, marginBps: -1 }).success);
});
