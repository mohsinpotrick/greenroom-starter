# Settlement Engine — Product Memo

**Candidate:** Mohsin  
**Role:** Applied AI PM — Greenroom  
**Date:** May 2026  
**Slice:** Vs Deal Calculator + Audit Trail + Ambiguity Detection  
**Branch:** settlement-engine  
**Repo:** https://github.com/mohsinpotrick/greenroom-starter/tree/settlement-engine

---

## Executive Summary

Greenroom's settlement tool is used by only 18% of its 340 paying
venues. The other 82% default to spreadsheets. This isn't a
preference — it's because the calculator fails on the most common
deal type in the industry. I picked the settlement calculator as my
slice because it is the root cause of the distrust, the disputes,
the spreadsheets, and the 2am anxiety. Fix the calculator, and
everything downstream improves.

This memo explains what I found, what I built, what I cut, and why.

---

## The Situation

At 2:14am on a Sunday, Mariana Reyes — lead booker at The Crescent,
a 650-capacity indie rock venue in Nashville — is doing settlement
math in a Google Sheet. She has Greenroom open in another tab. She
copies numbers from one into the other. She does this every week.

Settlement is the process of calculating how much to pay the artist
after a show. It happens every show night, always late, always under
time pressure. The tour manager is waiting. The artist's team wants
to know what they're taking home. The GM needs to approve before the
wire goes out Monday morning.

The most common deal type is a Vs deal: "$5,000 guarantee versus 80%
of net ticket revenue after expenses, whichever is greater." Mariana
has to calculate both sides and pay whichever is higher. Greenroom's
settlement tool cannot calculate this. It never could.

Mariana tried using the in-app tool in 2023. Every time she hit a
Vs deal — which is most weeks — the tool returned an error and she
had to switch to her spreadsheet anyway. Doing the work twice was
worse than just using the spreadsheet from the start. So she stopped
using the tool entirely. She is not the exception. This is the
pattern industry-wide: 82% of Greenroom's 340 paying venues default
to spreadsheets rather than use the in-app tool.

The cost isn't just time. It's trust. Tour manager Diego Velasquez
told he pre-calculates an expected payout range before every
settlement. If the venue's number lands in his range, the
conversation takes 20 minutes. If it doesn't, it takes 45 — and
he's verifying by hand across a desk at 2am. When he doesn't trust
the number, he signs anyway — because the artist needs to load out
and they're driving overnight. Then in the morning he tells the
agent what happened. That venue gets added to a list. Not a
blacklist — a list of venues he doesn't route through unless he has
to. The damage doesn't show up as a dispute in any database. It
shows up 18 months later when the bookings stop coming.

Sarah Kim, an agent at WME who routes shows through The Crescent,
confirmed this directly. She keeps a mental list of venues she routes
hard, routes reluctantly, and avoids. Settlement quality is one of
the signals she uses. She told: "A venue that settles well has
its operational house in order. A venue that settles badly is usually
a mess in other ways too."

Marcus Holland, the GM, lived this. Three years ago The Crescent had
a bad settlement experience with an indie agent. They thought it was
resolved. Eighteen months later Marcus noticed the agent's entire
roster had stopped routing through the venue. He called and asked.
That was approximately $80,000 in lost gross revenue over 18 months,
traced back to one settlement. Marcus also told that he and
Mariana collectively spend about 25 hours per month on settlement
and post-settlement cleanup. If that were five hours, that's 20
hours of senior labor back into booking and marketing — the levers
that actually grow revenue.

The Coastal Spell dispute in March 2025 crystallized the problem.
The deal email said "marketing recoup of $900 against gross." Mariana
read it as a deduction before the percentage was applied. The agent
read it as part of the expense cap. Both readings were reasonable.
Neither was wrong. The deal email was 80 words long and four of them
were ambiguous. The venue wrote a $720 check to resolve it. Mariana
noted in her follow-up to Marcus that this was the third marketing
recoup interpretation dispute that year — all with WME. The same
ambiguity, recurring, because there was no system to catch it before
settlement night.

---

## The Numbers

Before writing any code I queried the database directly. Every figure
in this memo comes from the data.

**Deal mix at The Crescent (537 shows over 24 months):**
- Vs deals: 195 shows — 36% of total
- Flat guarantees: 185 shows — 34% of total
- Percentage of net: 109 shows — 20% of total
- Door deals: 30 shows — 6% of total
- Percentage of gross: 18 shows — 3% of total

The original calculator supported only flat and percentage of gross:
203 of 537 deals — **37% supported, 63% unsupported.**

After our fix, the calculator supports flat, percentage of gross, Vs,
and percentage of net: 507 of 537 deals — **94% supported, 6%
unsupported.** The remaining 6% are door deals, which require a data
source not in the current schema.

**The 82% figure** is a customer-level metric from the CEO memo —
82% of Greenroom's 340 paying venues default to spreadsheets. It is
not a deal-level metric. Our 63% figure is deal-level, specific to
The Crescent. Both reflect the same root cause: a calculator that
fails on most real-world deals.

**The math bug:** The original calculator used the expense cap value
as the deduction amount instead of actual capped expenses. For the
Sunday Drivers show, the app showed $5,197.50. The correct answer is
$4,837.50 — a $359.50 error per show, absorbed silently by the venue,
never caught because there was no audit trail.

**The false dispute rate:** The CEO's reports show 4.4% dispute rate
— 22 of 502 past settlements marked disputed. Every single one of
those 22 has positive artist signoff: "Looks good — TM", "👍", "ok
wire monday", "Sign off." The real unresolved dispute rate is
effectively zero. Additionally, 2 future shows are marked disputed
and 1 is marked revised — statuses that are only reachable after
a show has been settled. These are impossible in a correctly
functioning state machine. Together, these findings point to a
systemic status integrity problem, not isolated data errors. Pri is
making strategic decisions on a dispute rate that is entirely false.

**Vs deal variants:** Within the 195 Vs deals, 31 have tier ratchets
(attendance-based percentage escalators) and 17 have NULL expense
caps (meaning the percentage applies to gross not net). Both variants
were being calculated incorrectly. Additionally, 37 shows across all
deal types have comps flagged as counting toward gross — a flag the
calculator was silently ignoring, systematically underpaying artists
by the face value of those comps multiplied by the deal percentage.

**Verification checks:** I verified zero shows with negative payouts,
zero shows with NULL percentages or guarantees on Vs deals, and zero
mismatches between stored gross and actual ticket sales. Six shows
have artist payouts exceeding ticket gross — all legitimate, all
cases where the guarantee floor exceeded total ticket revenue on
undersold shows.

---

## Why This Slice

I considered every problem surface the case study named: deal
modeling, audit trails, real-time prediction, the 2am walkthrough
conversation, post-show agent communication, dispute resolution.

I picked three that are tightly coupled: the calculator, the audit
trail, and deal ambiguity detection.

**The calculator is the root cause.** Every other problem is
downstream of it. Disputes happen because the math is wrong or
untraceable. Agents distrust PDFs because they can't see the working.
Tour managers verify by hand because they can't verify in the tool.
Fix the calculator and everything downstream improves.

**The audit trail is inseparable from the calculator.** A correct
number that no one can verify isn't better than an incorrect number
— it's just differently wrong. Diego pre-calculates a range before
every settlement. If our number matches his range and he can see why,
the conversation is instant. If he can't see the working, he has to
trust blindly — which he doesn't. The audit trail is what makes the
calculator trustworthy, not just correct.

**Ambiguity detection prevents the next Coastal Spell.** The $720
dispute happened because one sentence in a deal email was ambiguous.
There was no system to catch it before settlement night. Mariana said
it directly: "Most of the friction comes from things that were
knowable on Wednesday. If I knew those things on Wednesday I would email
the agent then. The Friday-night version of that conversation goes
much worse." I built the detection. Wednesday warnings are the
delivery mechanism — next ship.

### Why Not The Other Slices

**Dispute resolution UI:** The 22 disputes aren't real. They are
resolved settlements with stale statuses. Building a dispute
resolution UI before fixing status integrity would be building on
a false premise.

**Agent communication:** Sarah Kim told a good settlement
statement needs itemization, provenance, and tone. I built all
three into the audit trail. Fix the source before the delivery.

**Real-time prediction:** Not the reason 82% of customers use
spreadsheets. Mariana needs the math to work before she needs it
to predict.

**Wednesday pre-show warnings:** The most-wanted feature across all
four interviews. Requires deal ambiguity detection as its foundation.
I built the detection. The Wednesday digest is the next ship.

**Door deals:** 6% of deals. Require walk-up cash capture not in the
current schema. Explicitly out of scope with a clear unsupported
message.

---

## What I Built

### Layer 1 — Vs Deal Calculator

Extended the settlement engine from supporting 37% to 94% of deals.

**Standard Vs deals:** Guarantee versus percentage of net after
expenses, whichever is greater. Non-hospitality and hospitality
expenses are capped independently — because that is how deals are
actually written. Actual capped amounts are deducted, not the cap
values themselves.

**Vs-gross deals (17 deals):** When expense cap is NULL, the
percentage applies to gross not net. Detected automatically. Only
hospitality comes off before the percentage is applied.

**Tier ratchets (31 deals):** Attendance-based percentage escalators.
Actual tickets sold divided by venue capacity determines the
attendance rate. The applicable percentage tier is selected and
applied. The calculation shows which tier triggered and why.

**Comps toward gross (37 shows):** Comp tickets flagged as counting
toward gross are added to gross revenue before the percentage is
calculated. Shown as a separate line in the audit trail.

**Percentage of net (109 deals):** Same expense deduction logic as
Vs deals without the guarantee comparison. Previously unsupported.

**Reports page:** The reports dashboard had the supported deal types
hardcoded as flat and percentage of gross only. Updated to reflect
our newly supported types. Before this fix, Pri's dashboard still
showed 63% of deals as unsupported even after the calculator was
fixed. After the fix: 6% unsupported, 94% in-tool — accurately
reflected across the entire product.

### Layer 2 — Full Audit Trail

Every settlement calculation now shows its complete working.

Gross box office from POS. Comp gross added separately when
applicable. Ticket platform fees deducted. Net after fees.
Non-hospitality expenses with actual amount and capped amount both
shown. Hospitality expenses with the same treatment. Net after
expenses. Percentage calculation. Guarantee comparison with both
numbers visible. Winner clearly marked. Bonuses that triggered shown
with the reason. Bonuses that didn't trigger also shown — so when
the agent asks "what about that gross threshold bonus?" Mariana can
point to it immediately without a follow-up email.

When the stored spreadsheet number differs from our calculation, both
appear side by side — immediately surfacing discrepancies from the
old bug.

A summary card at the top shows three numbers before anything else:
artist payout, calculation basis, and deal type. Designed for the
2am conversation — Diego's three verification points, readable across
a desk in a dark back office without scrolling.

### Layer 3 — Deal Ambiguity Detection

Before settlement runs, deal notes are scanned for six patterns
derived entirely from real disputes in the dataset:

| Pattern | Source | Severity |
|---|---|---|
| Marketing recoup placement | Coastal Spell dispute — recurring 3x that year | Warning |
| External document reference | Multiple deal notes across dataset | Warning |
| Renegotiated terms | deal_show_0007 — bonus threshold $11k vs $6k | Warning |
| Unconfirmed or TBD terms | Multiple deal notes | Warning |
| Walkout pot threshold | Multiple Vs deals — frequently verbal | Info |
| Structured field mismatch | deal_show_0007 explicit flag in notes | Warning |

Flags appear above the settlement worksheet before the math runs.
Warning-level flags are amber. Informational flags are blue. Each
flag names the specific issue and tells Mariana exactly what to
verify and why.

**On the choice of rules-based over live AI:**

The production version uses a server-side Claude API call — deal
notes sent to Claude, structured flags returned, cached per deal,
API key never exposed to the browser. The full architecture is
documented in the codebase including the exact prompt design and
caching strategy.

For this prototype I implemented a rules-based pattern matcher.
Two reasons: the repo must run without credentials so evaluators
can reproduce it; and the patterns I hardcoded are exactly the
training signal for the Claude prompt — they come from real disputes,
not assumptions. The rules-based version catches known patterns
perfectly. The Claude version catches patterns we haven't seen yet.
That is the upgrade path.

### Disputed-But-Signed-Off Warning

An amber banner appears on any disputed settlement with positive
artist signoff. It shows the signoff verbatim and prompts Mariana
to update the status. This surfaces all 22 stale disputes and begins
correcting the false 4.4% dispute rate Pri is seeing in her reports.

---

## Design Decisions

**Expense caps are applied independently for hospitality and
non-hospitality.** Deals are written with two separate ceilings —
"expenses capped at $2,500, hospitality cap $400." One combined cap
would be wrong. The original calculator didn't make this distinction.

**Both actual and capped amounts are shown for every expense line.**
"Actual $1,097 — capped at $700" tells both sides of the table
exactly what happened. This is the information that makes the 2am
conversation short rather than long.

**Bonuses not triggered are shown alongside bonuses that triggered.**
Sarah Kim told me agents always ask about bonuses that didn't fire.
Showing them proactively eliminates a category of follow-up question.

**The summary card is designed for two people, not one.** Mariana
and Diego are both looking at this screen at 2am. The three numbers
at the top are Diego's three verification points against his
pre-calculated range. Everything else is supporting detail.

**Ambiguity flags appear before the math, not after.** If the flag
appears after the number, Mariana has to decide whether to reopen
something she's already shown Diego. If it appears before, she can
call the agent Wednesday and arrive Friday with a clean sheet.

**The disputed-but-signed-off banner is amber, not red.** Red
implies an active crisis. Amber implies a cleanup task. The status
discrepancy is real but not urgent — the settlement was already
verbally resolved.

---

## What I Cut And Why

**Door deals:** Require walk-up cash capture at the door — not in
the current schema. 30 shows, 6% of total. The calculator returns
a clear unsupported message. Adding door deal support requires a
schema change and a new data capture flow — a separate project.

**Shareable settlement link:** Diego's most specific request — pull
up the settlement on his phone during load-out so the conversation
is verification not discovery. Design is clear: same calculation
engine, read-only token-based URL, no authentication required. Cut
for scope. Next ship.

**Wednesday pre-show warning digest:** The feature every interviewee
asked for. Mariana said it directly: "Most of the friction comes
from things that were knowable on Wednesday — if I knew those things
on Wednesday I'd email the agent then." The ambiguity detection layer
is built. The Wednesday digest is the delivery mechanism — a
scheduled job, an email template, a notification surface. Cut because
the detection foundation had to come first. Immediate next ship.

**Bulk status cleanup flow:** A screen to resolve all 22 disputed-
but-signed-off settlements in one action. The warning banner is the
right first step. The bulk flow fixes Pri's reports immediately.
Cut for scope.

**Live Claude API ambiguity detection:** The production upgrade to
Layer 3. Catches ambiguity patterns we haven't seen yet. Cut because
the repo must run without credentials. Fully designed and documented
in the codebase. The six hardcoded patterns become few-shot examples
in the production Claude prompt.

---

## How I'd Validate This

**Signal 1 — In-app settlement rate**
Percentage of shows settled via the in-app calculator vs external
spreadsheet.
Baseline: 18% of venues actively use the tool (CEO memo).
Target: 50% of venues within 90 days of shipping.
Why 50%: we moved from 37% to 94% of deal types supported.
Adoption should more than double. 50% is conservative — accounting
for venues with ingrained spreadsheet habits. Venues with the
highest Vs deal concentration should adopt fastest.
Why 90 days: long enough to see behavior change across a full show
cycle, short enough to course-correct.

**Signal 2 — 2am conversation length**
Time from settlement draft to tour manager signoff, using timestamps
already stored in the settlement lifecycle table.
Baseline: unknown — no current measurement.
Target: median under 20 minutes.
Why 20 minutes: Diego told us directly — "Good ones take 20 minutes
max." Primary source benchmark.

**Signal 3 — Genuine dispute rate**
Settlements where signoff_text is NULL and status remains disputed
after 48 hours. Filters out the 22 false positives.
Baseline: zero genuine unresolved disputes currently.
Target: stay below 1% as volume grows.

**Signal 4 — Ambiguity flag resolution rate**
Of shows where Layer 3 fires a warning — what percentage result in
Mariana contacting the agent before show night vs discovering the
problem at 2am?
Target: 60% resolved pre-show within 60 days of shipping.
Why 60%: some flags will be false positives, some Mariana will
handle at the table. 60% means the feature is genuinely moving
problems from Friday midnight to Wednesday afternoon.

**Signal 5 — Agent trust (qualitative)**
Run the Sarah Kim interview again in 90 days. Ask the same questions
about settlement trust and statement quality. Compare answers.
Why qualitative: trust is hard to measure in a database. Sarah told
us "some statements feel like the venue is showing their work,
some feel like a fait accompli." We built the former. We need to
verify she experiences it that way.

---

## What I'd Ship Next

**1. Wednesday pre-show warning digest**
Weekly summary for Mariana: upcoming shows with ambiguous deal terms,
missing expenses, hospitality budgets at risk. The detection is
built. The digest is the delivery. This is what everyone asked for
— move problems from 2am to Wednesday.

**2. Shareable settlement link**
Read-only URL for Diego. He reviews the live calculation on his
phone during load-out. By the time he sits down with Mariana the
conversation is confirmation not negotiation. Based on Diego's
account of good vs bad settlements, this alone could cut median
conversation time from 45 minutes to 10.

**3. Bulk status cleanup flow**
One screen, one action: resolve all 22 disputed-but-signed-off
settlements and correct Pri's reports immediately.

**4. Live Claude API ambiguity detection**
Replace the rules-based pattern matcher with a server-side Claude
call. Same UI. Catches patterns we haven't seen yet. The six
hardcoded patterns become few-shot examples in the prompt.

**5. Door deal support**
Requires a schema change to capture walk-up cash. Once the data
exists, the calculator logic follows. Addresses the remaining 6%
of deals at The Crescent.

---

## The Insight That Drove Everything

Every person I spoke with said the same thing in different words.

Mariana: "I want fewer surprises in that 2am conversation."
Diego: "I'd love to pull up the settlement on my phone before I
sit down."
Marcus: "I wish she could see Wednesday whether the deal is going
to be clean or messy."
Sarah: "Settlement should be a structured collaboration between the
venue and the agency — not an asymmetric document the venue sends
the next day."

The calculator fix eliminates surprises from wrong math. The audit
trail eliminates surprises from untraceable numbers. The ambiguity
detection moves surprises from 2am Friday to Wednesday afternoon —
when there is still time to fix them with a five-minute phone call
instead of a three-day email thread.

The 2am conversation will always exist. The goal is to make it 20
minutes instead of 2 hours — and to make sure the number at the end
of it is one that both sides arrived at together, understand
completely, and trust.

Mariana said it best:

*"The settlement is half about the money, half about the proof."*

I built the proof.