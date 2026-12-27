import { expect, it } from "vitest";
import { can, permissions, type Permission } from "../../src/lib/domain";
import { guestResponse } from "../../src/server/guest";

it("limits guest permissions to the ten demo sections", () => {
  expect(
    (Object.keys(permissions) as Permission[])
      .filter((key) => can("GUEST", key))
      .sort(),
  ).toEqual([
    "admissions",
    "appointments",
    "beds",
    "billing",
    "consultations",
    "dashboard",
    "discharge",
    "doctors",
    "patients",
    "reports",
  ]);
});
it("searches fictional records and filters beds by ward without losing totals", () => {
  expect(
    guestResponse(["patients"], new URLSearchParams("q=WD-000001")),
  ).toMatchObject({ total: 1, data: [{ name: "Aarav Desai" }] });
  expect(
    guestResponse(
      ["beds"],
      new URLSearchParams("wardId=ward-0&status=OCCUPIED&limit=2&page=2"),
    ),
  ).toMatchObject({
    total: 3,
    counts: { AVAILABLE: 7, OCCUPIED: 3 },
    data: [{ status: "OCCUPIED" }],
  });
});
it("does not resolve staff identifiers or unknown resources", () => {
  for (const path of [
    ["users"],
    ["patients", "seed-patient-0"],
    ["__proto__"],
    ["reports", "constructor"],
  ]) {
    expect(() => guestResponse(path, new URLSearchParams())).toThrow();
  }
});
