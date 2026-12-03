import type { CheckResult } from "@/types";
import { minutesToLabel } from "./time";

export type ReasonCode =
  | "AVAILABLE"
  | "INVALID_INTERVAL"
  | "START_NOT_AFTER_NOW"
  | "DURATION_EXCEEDED"
  | "ROOM_BLOCKED"
  | "OVERLAP_CONFLICT";

export type AdapterMode = "normal" | "timeout" | "failure" | "unavailable";

export interface ExplainInput {
  roomLabel: string;
  start: number;
  end: number;
  isAvailable: boolean;
  reasonCode: ReasonCode;
}

export interface ExplainResult {
  explanation: string;
  source: "adapter" | "fallback";
}

const FALLBACK =
  "Unable to generate an explanation right now. Please check your input and try again.";

const MAX_EXPLANATION_LEN = 280;
const MAX_ROOM_LABEL_LEN = 100;

const VALID_CODES: ReasonCode[] = [
  "AVAILABLE",
  "INVALID_INTERVAL",
  "START_NOT_AFTER_NOW",
  "DURATION_EXCEEDED",
  "ROOM_BLOCKED",
  "OVERLAP_CONFLICT",
];

const REASON_MESSAGES: Record<Exclude<ReasonCode, "AVAILABLE">, string> = {
  INVALID_INTERVAL: "the start and end times don't form a valid range.",
  START_NOT_AFTER_NOW: "the start time must be after the current time.",
  DURATION_EXCEEDED: "a booking can't be longer than 2 hours.",
  ROOM_BLOCKED: "it is currently blocked.",
  OVERLAP_CONFLICT: "it overlaps an existing booking. Try a different time.",
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function deriveReasonCode(result: CheckResult): ReasonCode {
  if (result.available) return "AVAILABLE";
  const firstFail = result.checks.find((c) => !c.passed);
  if (!firstFail) return "INVALID_INTERVAL";
  switch (firstFail.label) {
    case "Valid time interval":
      return "INVALID_INTERVAL";
    case "Start is after current time":
      return "START_NOT_AFTER_NOW";
    case "Duration \u2264 120 minutes":
      return "DURATION_EXCEEDED";
    case "Room is not blocked":
      return "ROOM_BLOCKED";
    case "No overlap with existing bookings":
      return "OVERLAP_CONFLICT";
    default:
      return "INVALID_INTERVAL";
  }
}

export function validateExplainInput(input: unknown): input is ExplainInput {
  if (typeof input !== "object" || input === null) return false;
  const i = input as Record<string, unknown>;
  if (typeof i.roomLabel !== "string" || i.roomLabel.trim().length === 0) return false;
  if (i.roomLabel.length > MAX_ROOM_LABEL_LEN) return false;
  if (typeof i.start !== "number" || !Number.isFinite(i.start) || i.start < 0 || i.start > 1440)
    return false;
  if (typeof i.end !== "number" || !Number.isFinite(i.end) || i.end < 0 || i.end > 1440)
    return false;
  if (typeof i.isAvailable !== "boolean") return false;
  if (typeof i.reasonCode !== "string" || !VALID_CODES.includes(i.reasonCode as ReasonCode))
    return false;
  // Consistency invariant: isAvailable must agree with reasonCode.
  // AVAILABLE iff isAvailable === true; any mismatch is a caller wiring bug.
  if (i.isAvailable !== (i.reasonCode === "AVAILABLE")) return false;
  // Reversed or zero-duration intervals are malformed at the adapter boundary.
  if (i.start >= i.end) return false;
  return true;
}

function buildExplanation(input: ExplainInput): string {
  const room = input.roomLabel.trim();
  const timeRange = `${minutesToLabel(input.start)} to ${minutesToLabel(input.end)}`;

  if (input.isAvailable && input.reasonCode === "AVAILABLE") {
    return `${room} is available from ${timeRange}. You can book this time slot.`;
  }

  const reasonText =
    REASON_MESSAGES[input.reasonCode as Exclude<ReasonCode, "AVAILABLE">] ?? "";
  return `${room} is unavailable from ${timeRange} because ${reasonText}`;
}

// Mock LLM Adapter — stands in for a future language-model call.
// Receives only structured, validated availability data (never raw room/bookings).
// No network, no API keys, no real AI. Swap for a real adapter later — same interface.
export async function explainAvailability(
  input: ExplainInput,
  mode: AdapterMode = "normal"
): Promise<ExplainResult> {
  // Simulated failure modes — always return a safe fallback, never throw.
  if (mode === "unavailable") {
    return { explanation: FALLBACK, source: "fallback" };
  }
  if (mode === "timeout") {
    await delay(50);
    return { explanation: FALLBACK, source: "fallback" };
  }
  if (mode === "failure") {
    return { explanation: FALLBACK, source: "fallback" };
  }

  // Normal mode: validate input, then generate explanation.
  if (!validateExplainInput(input)) {
    return { explanation: FALLBACK, source: "fallback" };
  }

  const explanation = buildExplanation(input);
  if (explanation.length > MAX_EXPLANATION_LEN) {
    return { explanation: FALLBACK, source: "fallback" };
  }

  await delay(120);
  return { explanation, source: "adapter" };
}
