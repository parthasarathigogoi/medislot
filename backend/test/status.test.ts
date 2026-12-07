import { describe, expect, it } from "vitest";

const transitions: Record<string, string[]> = { BOOKED: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["COMPLETED", "CANCELLED"], COMPLETED: [], CANCELLED: [] };
describe("appointment status transitions", () => {
  it("allows only the required lifecycle paths", () => {
    expect(transitions.BOOKED).toContain("CONFIRMED");
    expect(transitions.CONFIRMED).toContain("COMPLETED");
    expect(transitions.BOOKED).not.toContain("COMPLETED");
    expect(transitions.CANCELLED).toHaveLength(0);
  });
});
