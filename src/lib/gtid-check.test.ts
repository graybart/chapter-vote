import { describe, expect, it } from "vitest";
import { checkGtid, MAX_WRONG, WINDOW_MS } from "./gtid-check";

const GTID = "901234567";
const fail = (id: string, times: number, now = 0) => {
  for (let i = 0; i < times; i++) checkGtid(id, GTID, "900000000", now);
};

describe("checkGtid", () => {
  it("accepts the right GTID, ignoring punctuation", () => {
    expect(checkGtid("a", GTID, "90-123 4567", 0)).toBe("ok");
  });

  it("lets members with no GTID on file through", () => {
    expect(checkGtid("b", null, "", 0)).toBe("ok");
  });

  it("locks after too many wrong guesses, even for the right GTID", () => {
    fail("c", MAX_WRONG - 1);
    expect(checkGtid("c", GTID, "900000000", 0)).toBe("mismatch");
    expect(checkGtid("c", GTID, GTID, 0)).toBe("locked");
  });

  it("unlocks when the window ends, and being locked doesn't extend it", () => {
    fail("d", MAX_WRONG + 50);
    expect(checkGtid("d", GTID, GTID, WINDOW_MS - 1)).toBe("locked");
    expect(checkGtid("d", GTID, GTID, WINDOW_MS)).toBe("ok");
  });

  it("starts over after a correct GTID", () => {
    fail("e", MAX_WRONG - 1);
    expect(checkGtid("e", GTID, GTID, 0)).toBe("ok");
    fail("e", MAX_WRONG - 1);
    expect(checkGtid("e", GTID, GTID, 0)).toBe("ok");
  });

  it("counts each member separately", () => {
    fail("f", MAX_WRONG);
    expect(checkGtid("g", GTID, GTID, 0)).toBe("ok");
  });
});
