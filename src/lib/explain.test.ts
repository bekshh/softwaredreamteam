import { describe, it, expect } from "vitest";
import {
  deriveReasonCode,
  validateExplainInput,
  explainAvailability,
  type ExplainInput,
  type AdapterMode,
} from "@/lib/explain";
import { checkAvailability } from "@/lib/availability";
import type { Room, Booking } from "@/types";

const CURRENT_TIME = 540; // 09:00

function makeRoom(overrides?: Partial<Room>): Room {
  const bookings: Booking[] = [
    { start: 600, end: 660, title: "Test Booking", owner: "T" },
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

function sentenceCount(text: string): number {
  return text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
}

// ──────────────────────────────────────────────
// deriveReasonCode — maps CheckResult to ReasonCode
// ──────────────────────────────────────────────
describe("deriveReasonCode", () => {
  it("returns AVAILABLE when all checks pass", () => {
    const result = checkAvailability(makeRoom(), 660, 720, CURRENT_TIME);
    expect(deriveReasonCode(result)).toBe("AVAILABLE");
  });

  it("returns INVALID_INTERVAL when start >= end", () => {
    const result = checkAvailability(makeRoom(), 720, 720, CURRENT_TIME);
    expect(deriveReasonCode(result)).toBe("INVALID_INTERVAL");
  });

  it("returns START_NOT_AFTER_NOW when start equals current time", () => {
    const result = checkAvailability(makeRoom(), 540, 570, CURRENT_TIME);
    expect(deriveReasonCode(result)).toBe("START_NOT_AFTER_NOW");
  });

  it("returns DURATION_EXCEEDED when duration > 120", () => {
    const result = checkAvailability(makeRoom(), 720, 841, CURRENT_TIME);
    expect(deriveReasonCode(result)).toBe("DURATION_EXCEEDED");
  });

  it("returns ROOM_BLOCKED when room is blocked", () => {
    const result = checkAvailability(
      makeRoom({ blocked: true, blockReason: "Maintenance" }),
      660,
      720,
      CURRENT_TIME
    );
    expect(deriveReasonCode(result)).toBe("ROOM_BLOCKED");
  });

  it("returns OVERLAP_CONFLICT when interval overlaps existing booking", () => {
    const result = checkAvailability(makeRoom(), 630, 690, CURRENT_TIME);
    expect(deriveReasonCode(result)).toBe("OVERLAP_CONFLICT");
  });
});

// ──────────────────────────────────────────────
// validateExplainInput — rejects empty, malformed, overly long input
// ──────────────────────────────────────────────
describe("validateExplainInput", () => {
  it("accepts a well-formed input", () => {
    expect(validateExplainInput(makeInput())).toBe(true);
  });

  it("rejects empty roomLabel", () => {
    expect(validateExplainInput(makeInput({ roomLabel: "   " }))).toBe(false);
  });

  it("rejects missing roomLabel", () => {
    const input = makeInput();
    delete (input as Partial<ExplainInput>).roomLabel;
    expect(validateExplainInput(input)).toBe(false);
  });

  it("rejects overly long roomLabel (> 100 chars)", () => {
    expect(validateExplainInput(makeInput({ roomLabel: "x".repeat(101) }))).toBe(false);
  });

  it("rejects non-finite start", () => {
    expect(validateExplainInput(makeInput({ start: NaN }))).toBe(false);
  });

  it("rejects start out of range (negative)", () => {
    expect(validateExplainInput(makeInput({ start: -1 }))).toBe(false);
  });

  it("rejects end out of range (> 1440)", () => {
    expect(validateExplainInput(makeInput({ end: 1441 }))).toBe(false);
  });

  it("rejects non-boolean isAvailable", () => {
    expect(
      validateExplainInput(makeInput({ isAvailable: "yes" as unknown as boolean }))
    ).toBe(false);
  });

  it("rejects unknown reasonCode", () => {
    expect(
      validateExplainInput(
        makeInput({ reasonCode: "UNKNOWN" as unknown as ExplainInput["reasonCode"] })
      )
    ).toBe(false);
  });

  it("rejects null", () => {
    expect(validateExplainInput(null)).toBe(false);
  });

  it("rejects non-object", () => {
    expect(validateExplainInput("hello")).toBe(false);
  });
});

// ──────────────────────────────────────────────
// explainAvailability — normal mode
// ──────────────────────────────────────────────
describe("explainAvailability — normal mode", () => {
  it("generates an explanation for an available room", async () => {
    const res = await explainAvailability(makeInput());
    expect(res.source).toBe("adapter");
    expect(res.explanation).toContain("Room A-101");
    expect(res.explanation).toContain("available");
  });

  it("generates an explanation for an unavailable room (overlap)", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "OVERLAP_CONFLICT" })
    );
    expect(res.source).toBe("adapter");
    expect(res.explanation).toContain("unavailable");
    expect(res.explanation).toContain("overlaps");
  });

  it("generates an explanation for a blocked room", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "ROOM_BLOCKED" })
    );
    expect(res.explanation).toContain("blocked");
  });

  it("generates an explanation for duration exceeded", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "DURATION_EXCEEDED" })
    );
    expect(res.explanation).toContain("longer than 2 hours");
  });

  it("generates an explanation for invalid interval", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "INVALID_INTERVAL" })
    );
    expect(res.explanation).toContain("valid range");
  });

  it("generates an explanation for start not after now", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "START_NOT_AFTER_NOW" })
    );
    expect(res.explanation).toContain("current time");
  });

  it("never exceeds two sentences", async () => {
    const codes: ExplainInput["reasonCode"][] = [
      "AVAILABLE",
      "INVALID_INTERVAL",
      "START_NOT_AFTER_NOW",
      "DURATION_EXCEEDED",
      "ROOM_BLOCKED",
      "OVERLAP_CONFLICT",
    ];
    for (const code of codes) {
      const isAvailable = code === "AVAILABLE";
      const res = await explainAvailability(makeInput({ isAvailable, reasonCode: code }));
      expect(sentenceCount(res.explanation)).toBeLessThanOrEqual(2);
    }
  });

  it("never exceeds 280 characters", async () => {
    const res = await explainAvailability(
      makeInput({ roomLabel: "Grand Auditorium — Main Building Complex", start: 1380, end: 1440 })
    );
    expect(res.explanation.length).toBeLessThanOrEqual(280);
  });

  it("does not invent booking details (no titles or owners)", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "OVERLAP_CONFLICT" })
    );
    expect(res.explanation).not.toContain("Test Booking");
    expect(res.explanation).not.toContain("owner");
  });
});

// ──────────────────────────────────────────────
// explainAvailability — failure modes (safe fallback)
// ──────────────────────────────────────────────
describe("explainAvailability — failure modes", () => {
  const modes: AdapterMode[] = ["timeout", "failure", "unavailable"];

  for (const mode of modes) {
    it(`returns fallback for mode="${mode}"`, async () => {
      const res = await explainAvailability(makeInput(), mode);
      expect(res.source).toBe("fallback");
      expect(res.explanation.length).toBeGreaterThan(0);
    });
  }

  it("returns fallback for invalid input in normal mode", async () => {
    const res = await explainAvailability(makeInput({ roomLabel: "" }), "normal");
    expect(res.source).toBe("fallback");
  });

  it("returns fallback for malformed input (null)", async () => {
    const res = await explainAvailability(null as unknown as ExplainInput, "normal");
    expect(res.source).toBe("fallback");
  });

  it("never throws — all modes resolve", async () => {
    const allModes: AdapterMode[] = ["normal", "timeout", "failure", "unavailable"];
    for (const mode of allModes) {
      const res = await explainAvailability(makeInput(), mode);
      expect(res).toBeDefined();
      expect(typeof res.explanation).toBe("string");
    }
  });
});

// ──────────────────────────────────────────────
// explainAvailability — never contradicts the checker
// ──────────────────────────────────────────────
describe("explainAvailability — does not contradict checker", () => {
  it("available input → explanation says available", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: true, reasonCode: "AVAILABLE" })
    );
    expect(res.explanation).not.toContain("unavailable");
  });

  it("unavailable input → explanation says unavailable", async () => {
    const res = await explainAvailability(
      makeInput({ isAvailable: false, reasonCode: "ROOM_BLOCKED" })
    );
    expect(res.explanation).toContain("unavailable");
  });
});
