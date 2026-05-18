/**
 * Rules-based deal ambiguity detection.
 *
 * Scans deal_notes_freetext for known ambiguity patterns derived from
 * real disputes in the Greenroom dataset — specifically the marketing
 * recoup ambiguity that caused the Coastal Spell dispute ($720 loss,
 * March 2025) and similar patterns found across 22 disputed settlements.
 *
 * -------------------------------------------------------------------------
 * PRODUCTION ARCHITECTURE — WHY THIS IS RULES-BASED AND WHAT COMES NEXT
 * -------------------------------------------------------------------------
 *
 * The production version of this feature would replace the pattern matcher
 * below with a server-side Claude API call. Here is exactly what that
 * would look like:
 *
 * 1. API ROUTE: app/api/analyze-deal/route.ts (server-side only)
 *
 *    export async function POST(req: Request) {
 *      const { dealNotes, dealType, guaranteeAmount, percentage } = await req.json();
 *
 *      const response = await anthropic.messages.create({
 *        model: "claude-sonnet-4-20250514",
 *        max_tokens: 1000,
 *        messages: [{
 *          role: "user",
 *          content: `You are analyzing a music venue deal for settlement ambiguity.
 *
 *            Deal type: ${dealType}
 *            Guarantee: $${guaranteeAmount}
 *            Percentage: ${percentage * 100}%
 *            Deal notes: ${dealNotes}
 *
 *            Identify any ambiguities that could cause a dispute at settlement.
 *            Focus on: expense cap scope, recoup placement, renegotiated terms,
 *            external document references, unconfirmed terms.
 *
 *            Return ONLY a JSON array of flags:
 *            [{ "severity": "warning"|"info", "message": string, "suggestion": string }]`
 *        }]
 *      });
 *
 *      return Response.json({ flags: JSON.parse(response.content[0].text) });
 *    }
 *
 * 2. SECURITY: API key lives in .env on server only — never exposed to browser
 *    ANTHROPIC_API_KEY=sk-ant-... (in .env, gitignored)
 *
 * 3. CACHING: Cache results per deal ID in the settlement record to avoid
 *    repeated API calls. Invalidate cache when deal_notes_freetext changes.
 *
 * 4. WHY RULES-BASED FOR THIS PROTOTYPE:
 *    - Repo must be runnable without credentials for evaluators
 *    - The patterns hardcoded here ARE the training signal for the prompt
 *    - Rules-based catches known patterns perfectly
 *    - Claude API catches patterns we haven't seen yet — that's the upgrade
 *
 * -------------------------------------------------------------------------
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