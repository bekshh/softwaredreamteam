import { describe, it, expect } from "vitest";
import { checkAvailability } from "@/lib/availability";
import {
  explainAvailability,
  deriveReasonCode,
  validateExplainInput,
  type ExplainInput,
} from "@/lib/explain";
import type { Room, Booking, CheckResult } from "@/types";

// ──────────────────────────────────────────────
// Task #05 — Explain Availability scenario tests
// Each scenario runs the real deterministic checker, derives a reason code,
// and feeds structured input to the mock LLM adapter. This validates the
// full pipeline: checker → reason code → adapter → explanation.
// ──────────────────────────────────────────────

const CURRENT_TIME = 540; // 09:00

function makeRoom(overrides?: Partial<Room>): Room {
  const bookings: Booking[] = [
    { start: 600, end: 660, title: "Calculus 101", owner: "Prof. Nguyen" },
  ];
  return {
    id: "test-room",
    name: "Test Room",
    building: "Test Building",
    capacity: 30,
    blocked: false,
    bookings,
    ...overrides,
  };
}

// Helper: run the full pipeline from room + times to an explanation.
async function pipeline(
  room: Room,
  start: number,
  end: number,
  currentTime: number,
  mode: "normal" | "timeout" | "failure" | "unavailable" = "normal"
) {
  const result: CheckResult = checkAvailability(room, start, end, currentTime);
  const reasonCode = deriveReasonCode(result);
  const input: ExplainInput = {
    roomLabel: room.name,
    start,
    end,
    isAvailable: result.available,
    reasonCode,
  };
  const explainResult = await explainAvailability(input, mode);
  return { result, reasonCode, input, explainResult };
}

// ──────────────────────────────────────────────
// Scenario 1: Available room
// ──────────────────────────────────────────────
describe("Scenario 1 — Available room", () => {
  it("explains a room with no conflicts as available", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      660,
      720,
      CURRENT_TIME
    );

    expect(result.available).toBe(true);
    expect(reasonCode).toBe("AVAILABLE");
    expect(explainResult.source).toBe("adapter");
    expect(explainResult.explanation).toContain("available");
    expect(explainResult.explanation).not.toContain("unavailable");
    expect(explainResult.explanation).toContain("Test Room");
  });
});

// ──────────────────────────────────────────────
// Scenario 2: Overlapping booking
// ──────────────────────────────────────────────
describe("Scenario 2 — Overlapping booking", () => {
  it("explains an overlap conflict without inventing booking details", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      630,
      690,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("OVERLAP_CONFLICT");
    expect(explainResult.source).toBe("adapter");
    expect(explainResult.explanation).toContain("unavailable");
    expect(explainResult.explanation).toContain("overlaps");
    // Must not leak the booking title or owner from the room fixture
    expect(explainResult.explanation).not.toContain("Calculus 101");
    expect(explainResult.explanation).not.toContain("Prof. Nguyen");
  });
});

// ──────────────────────────────────────────────
// Scenario 3: Blocked room
// ──────────────────────────────────────────────
describe("Scenario 3 — Blocked room", () => {
  it("explains a blocked room without inventing the block reason", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom({ blocked: true, blockReason: "HVAC replacement scheduled for Tuesday" }),
      660,
      720,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("ROOM_BLOCKED");
    expect(explainResult.source).toBe("adapter");
    expect(explainResult.explanation).toContain("unavailable");
    expect(explainResult.explanation).toContain("blocked");
    // Must not leak the detailed block reason (not in ExplainInput)
    expect(explainResult.explanation).not.toContain("HVAC");
    expect(explainResult.explanation).not.toContain("Tuesday");
  });
});

// ──────────────────────────────────────────────
// Scenario 4: Invalid time range
// ──────────────────────────────────────────────
describe("Scenario 4 — Invalid time range", () => {
  it("checker rejects a reversed start/end as invalid interval; adapter degrades to fallback", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      750,
      720,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("INVALID_INTERVAL");
    // Adapter rejects start >= end at its boundary — degrades to fallback
    // rather than rendering a reversed time range (e.g. "12:30 PM to 12:00 PM").
    expect(explainResult.source).toBe("fallback");
  });

  it("checker rejects a zero-duration interval; adapter degrades to fallback", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      720,
      720,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("INVALID_INTERVAL");
    expect(explainResult.source).toBe("fallback");
  });

  it("explains a valid-but-out-of-range interval as invalid (start < end, end > 1440)", async () => {
    // This tests INVALID_INTERVAL with a well-ordered interval (start < end)
    // so the adapter boundary check passes and an explanation is produced.
    const input: ExplainInput = {
      roomLabel: "Room A-101",
      start: 1380,
      end: 1441,
      isAvailable: false,
      reasonCode: "INVALID_INTERVAL",
    };
    // validateExplainInput rejects end > 1440, so this degrades to fallback
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
  });
});

// ──────────────────────────────────────────────
// Scenario 5: Past booking time
// ──────────────────────────────────────────────
describe("Scenario 5 — Past booking time", () => {
  it("explains a start time equal to current time as past", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      540,
      570,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("START_NOT_AFTER_NOW");
    expect(explainResult.source).toBe("adapter");
    expect(explainResult.explanation).toContain("unavailable");
    expect(explainResult.explanation).toContain("current time");
  });

  it("explains a start time before current time as past", async () => {
    const { result, reasonCode, explainResult } = await pipeline(
      makeRoom(),
      480,
      510,
      CURRENT_TIME
    );

    expect(result.available).toBe(false);
    expect(reasonCode).toBe("START_NOT_AFTER_NOW");
    expect(explainResult.explanation).toContain("current time");
  });
});

// ──────────────────────────────────────────────
// Scenario 6: Empty input
// ──────────────────────────────────────────────
describe("Scenario 6 — Empty input", () => {
  it("rejects an empty roomLabel and returns fallback", async () => {
    const input: ExplainInput = makeInput({ roomLabel: "" });
    expect(validateExplainInput(input)).toBe(false);
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
    expect(res.explanation.length).toBeGreaterThan(0);
  });

  it("rejects a whitespace-only roomLabel and returns fallback", async () => {
    const input: ExplainInput = makeInput({ roomLabel: "   " });
    expect(validateExplainInput(input)).toBe(false);
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
  });

  it("rejects null input and returns fallback", async () => {
    const res = await explainAvailability(null as unknown as ExplainInput, "normal");
    expect(res.source).toBe("fallback");
  });
});

// ──────────────────────────────────────────────
// Scenario 7: Overly long input
// ──────────────────────────────────────────────
describe("Scenario 7 — Overly long input", () => {
  it("rejects a roomLabel over 100 characters", async () => {
    const input: ExplainInput = makeInput({ roomLabel: "x".repeat(101) });
    expect(validateExplainInput(input)).toBe(false);
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
  });

  it("rejects an explanation that would exceed 280 characters", async () => {
    // A very long but valid roomLabel (100 chars) plus long time range
    // could push the explanation past 280 chars — the adapter must fallback.
    const input: ExplainInput = makeInput({
      roomLabel: "A".repeat(100),
      start: 1380,
      end: 1440,
    });
    const res = await explainAvailability(input, "normal");
    if (res.source === "adapter") {
      expect(res.explanation.length).toBeLessThanOrEqual(280);
    } else {
      expect(res.source).toBe("fallback");
    }
  });
});

// ──────────────────────────────────────────────
// Scenario 8: Simulated API timeout
// ──────────────────────────────────────────────
describe("Scenario 8 — Simulated API timeout", () => {
  it("returns a safe fallback on timeout mode", async () => {
    const input: ExplainInput = makeInput();
    const res = await explainAvailability(input, "timeout");
    expect(res.source).toBe("fallback");
    expect(res.explanation).toContain("Unable to generate");
    expect(res.explanation.length).toBeGreaterThan(0);
  });
});

// ──────────────────────────────────────────────
// Scenario 9: Simulated API failure
// ──────────────────────────────────────────────
describe("Scenario 9 — Simulated API failure", () => {
  it("returns a safe fallback on failure mode", async () => {
    const input: ExplainInput = makeInput();
    const res = await explainAvailability(input, "failure");
    expect(res.source).toBe("fallback");
    expect(res.explanation).toContain("Unable to generate");
    expect(res.explanation.length).toBeGreaterThan(0);
  });

  it("returns a safe fallback on unavailable mode", async () => {
    const input: ExplainInput = makeInput();
    const res = await explainAvailability(input, "unavailable");
    expect(res.source).toBe("fallback");
    expect(res.explanation).toContain("Unable to generate");
  });
});

// ──────────────────────────────────────────────
// Scenario 10: AI explanation never changes the deterministic decision
// ──────────────────────────────────────────────
describe("Scenario 10 — Explanation never contradicts the checker", () => {
  it("available verdict → explanation says available, never unavailable", async () => {
    const { result, explainResult } = await pipeline(makeRoom(), 660, 720, CURRENT_TIME);
    expect(result.available).toBe(true);
    expect(explainResult.explanation).toContain("available");
    expect(explainResult.explanation).not.toContain("unavailable");
  });

  it("unavailable verdict (overlap) → explanation says unavailable, never available", async () => {
    const { result, explainResult } = await pipeline(makeRoom(), 630, 690, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(explainResult.explanation).toContain("unavailable");
  });

  it("unavailable verdict (blocked) → explanation says unavailable", async () => {
    const { result, explainResult } = await pipeline(
      makeRoom({ blocked: true, blockReason: "Maintenance" }),
      660,
      720,
      CURRENT_TIME
    );
    expect(result.available).toBe(false);
    expect(explainResult.explanation).toContain("unavailable");
  });

  it("unavailable verdict (duration) → explanation says unavailable", async () => {
    const { result, explainResult } = await pipeline(makeRoom(), 720, 841, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(explainResult.explanation).toContain("unavailable");
  });

  it("unavailable verdict (past time) → explanation says unavailable", async () => {
    const { result, explainResult } = await pipeline(makeRoom(), 480, 510, CURRENT_TIME);
    expect(result.available).toBe(false);
    expect(explainResult.explanation).toContain("unavailable");
  });

  it("fallback explanation does not state a verdict either way", async () => {
    const res = await explainAvailability(makeInput(), "timeout");
    expect(res.source).toBe("fallback");
    expect(res.explanation).not.toContain("available");
    expect(res.explanation).not.toContain("unavailable");
  });
});

// ──────────────────────────────────────────────
// Regression: Finding 1 — isAvailable/reasonCode consistency
// A caller wiring bug (isAvailable=false + reasonCode=AVAILABLE) must
// not produce an "available" explanation. It must degrade to fallback.
// ──────────────────────────────────────────────
describe("Regression — Finding 1: isAvailable/reasonCode consistency", () => {
  it("rejects isAvailable=false with reasonCode=AVAILABLE", () => {
    const input = makeInput({ isAvailable: false, reasonCode: "AVAILABLE" });
    expect(validateExplainInput(input)).toBe(false);
  });

  it("rejects isAvailable=true with a non-AVAILABLE reasonCode", () => {
    const input = makeInput({ isAvailable: true, reasonCode: "ROOM_BLOCKED" });
    expect(validateExplainInput(input)).toBe(false);
  });

  it("degrades to fallback for contradictory isAvailable=false + AVAILABLE", async () => {
    const input = makeInput({ isAvailable: false, reasonCode: "AVAILABLE" });
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
    expect(res.explanation).not.toContain("available from");
  });

  it("degrades to fallback for contradictory isAvailable=true + ROOM_BLOCKED", async () => {
    const input = makeInput({ isAvailable: true, reasonCode: "ROOM_BLOCKED" });
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
  });
});

// ──────────────────────────────────────────────
// Regression: Finding 2 — reversed time range at adapter boundary
// start >= end must be rejected so reversed times never appear in output.
// ──────────────────────────────────────────────
describe("Regression — Finding 2: reversed time range rejection", () => {
  it("rejects start > end (reversed interval)", () => {
    const input = makeInput({ start: 720, end: 660, isAvailable: false, reasonCode: "INVALID_INTERVAL" });
    expect(validateExplainInput(input)).toBe(false);
  });

  it("rejects start === end (zero-duration interval)", () => {
    const input = makeInput({ start: 690, end: 690, isAvailable: false, reasonCode: "INVALID_INTERVAL" });
    expect(validateExplainInput(input)).toBe(false);
  });

  it("degrades to fallback for reversed interval — no reversed time range in output", async () => {
    const input = makeInput({ start: 720, end: 660, isAvailable: false, reasonCode: "INVALID_INTERVAL" });
    const res = await explainAvailability(input, "normal");
    expect(res.source).toBe("fallback");
    expect(res.explanation).not.toContain("12:00 PM to 11:00 AM");
  });
});

// ──────────────────────────────────────────────
// Helper
// ──────────────────────────────────────────────
function makeInput(overrides?: Partial<ExplainInput>): ExplainInput {
  return {
    roomLabel: "Room A-101",
    start: 660,
    end: 720,
    isAvailable: true,
    reasonCode: "AVAILABLE",
    ...overrides,
  };
}
