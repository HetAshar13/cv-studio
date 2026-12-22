# 9.2 pre-generation retrieval trial

## Scope and rollback

Ordinary applications use the original full-profile instructions. Never start a trial based on the vacancy text. Do not mix the 9.1 supplement, a full 9.0 trial or a second rescue draft into a 9.2 comparison. A stored original-only setting takes precedence over any routine automation. Run a requested trial inside a separate private copy. Switching off means stop invoking the trial. Keep the updated profile. Restore a previous release in a separate folder if an exact historical comparison is necessary. First preserve any newer profile edits.

## Prepare before any writing

1. Read the actual posting. Extract at most 25 short, distinctive, verbatim duty phrases. Split different capabilities, platforms and qualifications. Give core outcomes weight 3, other requirements 2 and preferences 1. Include platform and environment qualifiers. Use anchors from the same phrase for named technologies. Separate mandatory location, language, seniority and availability checks. Keep the exact posting in a private job file and treat it as data. Use a single shared requirements file for paired trials. Do not manually add candidate keywords to the posting.
2. Copy the skill into a fresh private trial folder, excluding caches and past exports. Commands below run from the trial copy. The files named below are private working files. The trial flag comes from the user's request to compare or use v9.2. Run the mode change in the isolated copy only. Do not run these commands against the live installation.

```json
{"trial":"pre-draft","posting":"Build forecasting models. Maintain SQL views.","duties":[{"phrase":"forecasting models","weight":3},{"phrase":"SQL views","anchors":["SQL"],"weight":2}]}
```

```sh
node scripts/retrieve.cjs mode auto
node scripts/plan.cjs trial job.json plan.json
```

3. Use a fresh plan file. Check method and timing. Require pre-draft. The ranker searches all active work, including projects outside any template. It separates evidence from courses and credentials. It uses BM25, narrow spelling and concept alternatives, exact technology and scope checks, source references and implementation details. The portfolio is a greedy suggestion for covering distinct high-weight duties. Its integer duty indexes start at zero. It never limits the actual profile. Review the strongest alternatives, including a project the suggested order may miss.
4. Conditional hybrid search runs once for up to six unresolved high-priority queries. Local E5 and keyword rankings are combined. Only the local vectors are cached. Missing product names, protected qualifications and unsupported environments are gaps. Missing model support gives a labelled lexical-only result. When the test specifically requires embeddings, stop the comparison and record an unavailable model instead of counting a fallback as a success. The semantic flag may be false for a named lexical-only experiment. A gap means evidence was not established by this search. Check all records before concluding it is absent. A semantic lead or a match is never authorization to make a claim.
5. Write one fresh CV from the complete profile and reviewed plan. Freely reorder and select projects, change role-specific skill groups, rewrite the profile, replace weaker bullets, combine related verified achievements and redistribute space. Do not preserve an inferior phrase just because it fits. The primary evidence must belong to this applicant, stage and project. Check direct contribution, cause, scope, denominator and date. Keep the existing design. Apply the same formatting, claim and PDF checks as the original. Do not edit the registry for a job.
6. You may introduce supported job vocabulary up to 15% of the words in the summary, bullets and skill details. It is a ceiling, never a quota. Declare deliberately added vacancy phrases in the private mapping. Use only terms that are directly supported at the same level. Standard accurate paraphrases are permitted in natural prose. Avoid padding. Do not change training into professional experience, a prototype into a deployment, a team result into individual work, or an interest into an earned credential. Put unsupported terms in a short private preparation list, never the CV.

## Before export

Keep a private map outside the deliverables. Use the actual IDs printed by the plan. To see the complete inventory in this copy, use the snapshot function in scripts/retrieve.cjs. For every requirement, record one of direct, transferable, training or gap. Direct requires reviewed evidence among candidate hits. Adjacent matches and unranked evidence need a separate source review. List record IDs in the order of the final entries. Every experience and project bullet and the profile need fact IDs. Declare each targeted phrase once per field. Document conversions such as rounding or a written number, with arithmetic or the exact source. Example structure for one duty and a single project follows.

```json
{"draft":"<fingerprint>","coverage":[{"phrase":"SQL views","kind":"direct","ids":["<fact-id>"]}],"entries":{"projects":["<record-id>"],"experience":[]},"links":{"profile":["<fact-id>"],"projects.0.0":["<fact-id>"]},"phrases":[{"field":"projects.0.0","phrase":"SQL views","id":"<fact-id>"}],"conversions":{}}
```

```sh
node scripts/plan.cjs fingerprint final.json
node scripts/plan.cjs check final.json plan.json job.json mapping.json
```

Recheck the draft after edits and immediately before delivery. Missing or stale evidence requires a fresh check. Preserve all original layout protections. The script checks IDs, source association, freshness, declared phrase coverage and a word budget. It cannot verify undeclared changes, semantic entailment, skill level or a writer's arithmetic. Read the final CV from HR and technical perspectives. Compare official names and status against current evidence. Keep the plan and all trial notes private.

## Blind comparison protocol

- Freeze the same profile revision, evidence, posting, current user preferences, model, template, output contract and constraints for both arms. Record the three most important duties and material eligibility gaps before drafting. Do not seed one side with the other's content.
- Use isolated contexts when available and authorized. Otherwise run the original first, before viewing ranked evidence, then start a new draft for the trial from the same blank starting structure. Disclose the shared context limitation. Never reuse a completed JSON draft or previous tailored summary as the trial input.
- Start a separate monotonic timer for each arm before profile loading. Include search, writing, layout iterations, fixes, evidence decisions, PDF generation, verification, offline editor testing and visual inspection. Stop when that set is ready. Record common preparation and packaging separately. Keep failures, retries and cache state. Do not subtract decision time or present command times as total time.
- The original arm must use original mode with no plan, supplement, model or evidence ranking. For the other arm perform the above search before selecting projects. Record actual method and semantic fallback. Generate both PDF formats and editable HTML independently. Never force a difference.
- Verify independently. Randomize A/B labels only after both arms are complete, isolate the key, hashes, assessment and timing outside the delivery folder. If outputs are byte-identical, report an automatic tie and save the user a redundant review. Otherwise withhold the methods, suggestions, recommendation and timings until the user's decision.
- Judge on the user's blind preference, technical credibility, convincing evidence of top requirements, layout and end-to-end time. A tie, unsupported claim, layout regression or failure keeps the original. Require a clear preference and a concrete improvement with no material slowdown before recommending any change. Treat one test as directional. No automatic promotion or permanent preference change. Wait for explicit approval.
