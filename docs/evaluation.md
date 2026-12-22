# Testing and activation

## Reproduce the small search experiment

Run `npm test`, then follow [model setup](retrieval.md) and run `npm run benchmark -- --model`. Set CV_TEST_MODEL=1 when running tests to include real inference. The default tests are offline and the optional model test is explicitly skipped. Use a fresh clone for verification.

Ten fictional facts each have one expected answer. Four queries use Italian. One local Windows CPU run with Node 24 and the pinned model produced the following results. Timings include process startup for the optional model. The script prints raw ranks and elapsed milliseconds.

| Method | First | Top three | Mean reciprocal rank |
|---|---:|---:|---:|
| BM25 | 5/10 | 5/10 | 0.50 |
| Multilingual E5 | 10/10 | 10/10 | 1.00 |
| Combined | 10/10 | 10/10 | 1.00 |

This tiny development set favors obvious semantic matches. It does not show a hybrid advantage over E5, prove better CVs or predict interview rates. Try new wording and deliberately unsupported queries. Inspect false matches separately. Search returns candidates. The writing agent must abstain on unsupported requirements.

## Evaluate a family locally

Freeze the profile, duties, qualification gaps, accepted alternative evidence and model settings. Reserve three unseen jobs per family. For each, run three pairs alternating order with fresh contexts. Compare the current full profile to the candidate workflow. Keep separate forced retrieval examples so a fallback cannot inflate the retrieval score. Record the time from accepted job to both checked PDFs and editor, including retries. Report setup, cold and warm lookup, extra drafts, calls, storage and token usage separately where available.

Use randomized labels. Have reviewers check opening relevance, eligibility, scope, metrics, contribution, links and layout. Mark a loss as -1, tie as 0 and candidate win as 1. Do not mark the same agent's self-review as independent. Keep reviewer reasons and actual measurements privately. Require a clear, repeatable benefit. Small pilots are evidence for a limited rollout only.

The following abbreviated report shows one job and one run. It is intentionally insufficient for approval. Supply three different job IDs with three measured runs each, and a context string specific to the current setup.

```json
{"family":"bi","method":"hybrid","context":"client-model-language-config","safetyPassed":true,"resourcesReviewed":true,"jobs":[{"id":"job-a","heldOut":true,"runs":[{"valid":true,"hr":1,"technical":0,"originalMs":41000,"candidateMs":40400,"originalPriorities":["reporting"],"candidatePriorities":["reporting","validation"]}]}]}
```

Use `node scripts/gate.cjs private/report.json` for a dry run. The tool evaluates supplied measurements. It cannot authenticate reviewer judgments. Only apply a reviewed report with `--apply`. A failed report demotes its family. A shared safety failure clears approvals. Recheck after changes to the agent, ranking, model or configuration. Unknown and mixed roles use the original method until separately tested.

- No reviewer loss, missing validity checks or lost stable priorities. Stability means a correctly scoped priority appeared in all three trials.
- Median candidate/original duration at most 1.05 overall and 1.15 per job.
- Win in two jobs by a majority of quality judgments, add stable coverage on two jobs, or improve median time by at least 10% on two jobs without an overall slowdown.
- Require the same visual design, one page in both layouts, and equivalent editor exports. Block publication for leaked data, fabricated claims, broken recovery or renderer regressions.

See scripts/gate.cjs for exact rules. Local routing files contain no bundled approvals.
