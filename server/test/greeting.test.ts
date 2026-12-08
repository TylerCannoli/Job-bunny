import { describe, expect, it } from "vitest";
import { buildGreeting } from "../src/greeting.js";

const tz = "America/Chicago";
const now = new Date("2026-11-04T20:00:00Z"); // 2pm Chicago

describe("greeting", () => {
  it("first visit is excited", () => {
    const g = buildGreeting(null, now, tz);
    expect(g.bucket).toBe("first");
    expect(g.excited).toBe(true);
  });
  it("same calendar day → 'Back already?' style", () => {
    const g = buildGreeting("2026-11-04T14:00:00Z", now, tz);
    expect(g.bucket).toBe("same_day");
    expect(g.excited).toBe(false);
  });
  it("yesterday local time counts as 'days' even if < 24h", () => {
    // 2026-11-04 01:00 UTC is Nov 3 19:00 in Chicago
    const g = buildGreeting("2026-11-04T01:00:00Z", now, tz);
    expect(g.bucket).toBe("days");
  });
  it("one week → excited, ear springs up", () => {
    const g = buildGreeting("2026-10-27T20:00:00Z", now, tz);
    expect(g.bucket).toBe("week");
    expect(g.excited).toBe(true);
    expect(g.state).toBe("excited");
  });
  it("a month → missing-person report", () => {
    const g = buildGreeting("2026-10-01T20:00:00Z", now, tz);
    expect(g.bucket).toBe("month");
    expect(g.text).toMatch(/ALIVE|MONTH|prodigal/);
  });
});
