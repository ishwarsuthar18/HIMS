import { describe, expect, it } from "vitest";
import {
  can,
  csvCell,
  hospitalDay,
  paymentStatus,
  totals,
  transition,
  validSlot,
} from "../../src/lib/domain";
describe("exact billing", () => {
  it("calculates integer paise with discount and rounded basis-point tax", () => {
    expect(totals([{ quantity: 3, unitPrice: 10001 }], 100, 500)).toEqual({
      subtotal: 30003,
      discount: 100,
      taxBps: 500,
      tax: 1495,
      total: 31398,
    });
  });
  it("rejects excessive discount and invalid charges", () => {
    expect(() => totals([{ quantity: 1, unitPrice: 100 }], 101)).toThrow();
    expect(() => totals([{ quantity: 0, unitPrice: 100 }])).toThrow();
    expect(() => totals([{ quantity: 1, unitPrice: -1 }])).toThrow();
    expect(() => totals([{ quantity: 1, unitPrice: 1.2 }])).toThrow();
  });
  it("handles unpaid, partial, settled and zero totals", () => {
    expect(paymentStatus(100, 0)).toBe("UNPAID");
    expect(paymentStatus(100, 50)).toBe("PARTIALLY_PAID");
    expect(paymentStatus(100, 100)).toBe("PAID");
    expect(paymentStatus(0, 0)).toBe("PAID");
    expect(() => paymentStatus(100, 101)).toThrow();
  });
});
describe("workflow rules", () => {
  it("enforces appointment transitions", () => {
    expect(() => transition("BOOKED", "CHECKED_IN")).not.toThrow();
    expect(() => transition("CANCELLED", "COMPLETED")).toThrow();
    expect(() => transition("BOOKED", "COMPLETED")).toThrow();
  });
  it("restricts role permissions", () => {
    expect(can("ADMIN", "billing")).toBe(true);
    expect(can("RECEPTION", "billing")).toBe(false);
    expect(can("DOCTOR", "dischargeFinalise")).toBe(false);
    expect(can("NURSE", "bedWrite")).toBe(true);
  });
  it("converts hospital day boundaries to UTC", () => {
    expect(hospitalDay("2026-12-16").gte.toISOString()).toBe(
      "2026-12-15T18:30:00.000Z",
    );
  });
  it("checks slot alignment, configured day and future dates", () => {
    const a = [{ day: 3, startMinute: 540, endMinute: 600, slotMinutes: 30 }];
    const now = new Date("2026-12-15T00:00Z");
    expect(validSlot(new Date("2026-12-16T03:30Z"), a, now)).toBe(true);
    expect(validSlot(new Date("2026-12-16T03:45Z"), a, now)).toBe(false);
    expect(validSlot(new Date("2026-12-16T04:30Z"), a, now)).toBe(false);
    expect(validSlot(new Date("2026-12-09T03:30Z"), a, now)).toBe(false);
  });
  it("escapes spreadsheet formulas and quotes", () => {
    expect(csvCell("=1+1")).toBe('"\'=1+1"');
    expect(csvCell('a"b')).toBe('"a""b"');
  });
});
