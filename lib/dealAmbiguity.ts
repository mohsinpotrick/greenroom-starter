/**
 * Rules-based deal ambiguity detection.
 *
 * Scans deal_notes_freetext for known ambiguity patterns derived from
 * real disputes in the Greenroom dataset — specifically the marketing
 * recoup ambiguity that caused the Coastal Spell dispute ($720 loss,
 * March 2025) and similar patterns found across 22 disputed settlements.
 *
 * Production version would replace this with a server-side Claude API
 * call at /api/analyze-deal. The patterns hardcoded here are exactly
 * the training signal we would use to prompt the model. The rules-based
 * version catches known patterns perfectly. The Claude version would
 * catch patterns we haven't seen yet.
 */

export type AmbiguityFlag = {
  severity: "warning" | "info";
  pattern: string;
  message: string;
  suggestion: string;
};

const AMBIGUITY_PATTERNS: {
  pattern: RegExp;
  severity: AmbiguityFlag["severity"];
  pattern_name: string;
  message: string;
  suggestion: string;
}[] = [
  {
    pattern: /recoup.*against gross|marketing recoup/i,
    severity: "warning",
    pattern_name: "marketing_recoup_placement",
    message: "Marketing recoup detected — placement is ambiguous",
    suggestion:
      "Confirm with agent whether this recoup sits inside or outside the expense cap before settling. The Coastal Spell dispute (March 2025) was caused by exactly this ambiguity.",
  },
  {
    pattern: /per.*email|see.*email|per.*memo|see.*memo|per.*thread/i,
    severity: "warning",
    pattern_name: "external_reference",
    message: "Deal references an external document",
    suggestion:
      "Deal terms point to an email or memo not captured here. Verify the referenced document matches structured fields before settling.",
  },
  {
    pattern: /renegotiated|re-negotiated|updated.*before|changed.*before|was \d+\/\d+/i,
    severity: "warning",
    pattern_name: "renegotiated_terms",
    message: "Deal was renegotiated — structured fields may be stale",
    suggestion:
      "Notes indicate deal terms changed after initial entry. Confirm structured fields reflect the final agreed terms, not the original ones.",
  },
  {
    pattern: /confirm before|tbd|to be confirmed|to be determined|pending/i,
    severity: "warning",
    pattern_name: "unconfirmed_terms",
    message: "Deal has unconfirmed terms",
    suggestion:
      "Notes contain TBD or pending items. Resolve these with the agent before running settlement.",
  },
  {
    pattern: /walkout pot/i,
    severity: "info",
    pattern_name: "walkout_pot",
    message: "Walkout pot detected",
    suggestion:
      "Verify the breakeven threshold for the walkout pot matches the structured bonus fields. Walkout pot calculations are often negotiated verbally and captured imprecisely.",
  },
  {
    pattern: /note.*structured|structured.*still reflects|confirm before settlement/i,
    severity: "warning",
    pattern_name: "structured_field_mismatch",
    message: "Notes flag a discrepancy with structured fields",
    suggestion:
      "Deal notes explicitly flag a mismatch between prose terms and structured fields. Verify before settling.",
  },
  {
    pattern: /whichever.*greater|whichever.*higher|whichever.*larger/i,
    severity: "info",
    pattern_name: "vs_deal_confirmation",
    message: "Vs deal terms confirmed in notes",
    suggestion:
      "Verify the guarantee amount and percentage in structured fields match the prose description exactly.",
  },
];

export function analyzeDealNotes(
  notes: string | null | undefined
): AmbiguityFlag[] {
  if (!notes || notes.trim().length === 0) return [];

  const flags: AmbiguityFlag[] = [];

  for (const rule of AMBIGUITY_PATTERNS) {
    if (rule.pattern.test(notes)) {
      flags.push({
        severity: rule.severity,
        pattern: rule.pattern_name,
        message: rule.message,
        suggestion: rule.suggestion,
      });
    }
  }

  return flags;
}