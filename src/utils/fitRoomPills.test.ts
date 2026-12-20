import { describe, expect, it } from "vitest";
import { fitRoomPillStyles } from "./fitRoomPills";

describe("fitRoomPillStyles", () => {
  it("keeps natural widths when the row fits", () => {
    expect(fitRoomPillStyles([40, 50], 120)).toEqual([
      { flex: "0 0 auto", maxWidth: "none" },
      { flex: "0 0 auto", maxWidth: "none" },
    ]);
  });

  it("keeps short pills and shrinks long ones when the row overflows", () => {
    expect(fitRoomPillStyles([40, 120], 100)).toEqual([
      { flex: "0 0 auto", maxWidth: "40px" },
      { flex: "1 1 0", maxWidth: "54px" },
    ]);
  });
});
