/**
 * A set: sections an agent queues in one call for the tab to play in order,
 * so the music keeps moving after the agent's turn ends. The tab only plays
 * what the agent wrote; it composes nothing itself.
 */
import { isJsonNumber, jsonMembers, jsonText, type JsonValue } from "./json.ts";
import { validatePatternCode, validatePatternTitle } from "./pattern.ts";

export const MAX_SET_SECTIONS = 12;
export const MIN_SECTION_MINUTES = 0.5;
export const MAX_SECTION_MINUTES = 30;
export const DEFAULT_SECTION_MINUTES = 4;

// A type alias with no optional members, so a set travels as a JsonValue.
export type SetSection = {
  code: string;
  title: string | null;
  minutes: number;
};

export type ParsedSet =
  | { ok: true; sections: SetSection[] }
  | { ok: false; error: string };

/** Decode a set from untrusted JSON; the error is written for the agent. */
export function parseSetSections(value: JsonValue | undefined): ParsedSet {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "queue_set requires a non-empty sections array." };
  }
  if (value.length > MAX_SET_SECTIONS) {
    return {
      ok: false,
      error: `A set holds at most ${MAX_SET_SECTIONS} sections; queue the rest later.`,
    };
  }
  const sections: SetSection[] = [];
  for (const [index, candidate] of value.entries()) {
    const fields = jsonMembers(candidate);
    const code = validatePatternCode(jsonText(fields?.get("code")) ?? "");
    if (code === null) {
      return {
        ok: false,
        error: `Section ${index + 1} needs a non-empty code string within the pattern size limit.`,
      };
    }
    const minutes = fields?.get("minutes") ?? DEFAULT_SECTION_MINUTES;
    if (
      !isJsonNumber(minutes) ||
      minutes < MIN_SECTION_MINUTES ||
      minutes > MAX_SECTION_MINUTES
    ) {
      return {
        ok: false,
        error:
          `Section ${index + 1} minutes must be a number from ` +
          `${MIN_SECTION_MINUTES} to ${MAX_SECTION_MINUTES}.`,
      };
    }
    const title = validatePatternTitle(jsonText(fields?.get("title")) ?? "");
    sections.push({ code, title, minutes });
  }
  return { ok: true, sections };
}
