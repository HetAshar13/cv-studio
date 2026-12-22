# Evaluation

## What the public tests cover

The tests use fictional records and temporary directories. The two example layouts contain the same fictional applicant. The suite checks page layout, exports, privacy boundaries, record changes, search routing, stale reviews, training versus experience, evidence ownership and model fallback.

| Run | Result | What it checks |
| --- | --- | --- |
| `npm test` | 66 passed, 1 skipped | Default workflow without downloading a model |
| `CV_TEST_MODEL=1` with the model installed | 67 passed | Includes real local embedding inference |
| `npm run review-demo` | One supported edit, then zero queries | A weak description gains evidence and an already covered draft stays intact |
| `npm run sample` and PDF verifier | Two one-page PDFs | Signature and ATS share the draft and match their editor |

These results are for the v9.3 public implementation on Windows with Node.js 24.22.1. The [CI workflow](../.github/workflows/test.yml) also runs the offline suite on Linux and Windows with Node 20 and 24. The optional model job runs on manual dispatch.

## Reproduce the checks

Run in a fresh clone with Node 20+ and npm. The verifier also requires Python and PyMuPDF.

```sh
npm test
npm run review-demo
npm run sample
python -m pip install PyMuPDF
python scripts/verify.py output/sample.pdf
```

Use a fresh output name on repeat builds. The renderer protects existing files. To reproduce the multilingual retrieval experiment, follow the [model setup](retrieval.md#run-it), then run the following.

```sh
npm run benchmark -- --model
```

To exercise model inference in the test suite, use `CV_TEST_MODEL=1 npm test` on macOS or Linux. In PowerShell, set `$env:CV_TEST_MODEL = "1"` and run `npm test`.

## Retrieval experiment

The [benchmark source](../scripts/benchmark.cjs) contains ten fictional facts and ten queries, four in Italian. Each query has one expected result. The benchmark compares the search methods directly. It bypasses the agent's decision to search.

| Search method | Expected fact first | In top three | Mean reciprocal rank | One local run |
| --- | ---: | ---: | ---: | ---: |
| BM25 | 5/10 | 5/10 | 0.50 | 3 ms |
| Multilingual E5 | 10/10 | 10/10 | 1.00 | 3,764 ms |
| Hybrid with reciprocal rank fusion | 10/10 | 10/10 | 1.00 | 3,647 ms |

Times cover one batch of ten queries per method, including model startup where applicable. Hardware and runtime conditions affect these numbers. The small timing difference between E5 and hybrid is insufficient to rank their speed. Mean reciprocal rank averages the inverse rank of the correct fact, counting a missing result as zero.

**What we learned.** The keyword method struggled with paraphrases and cross-language matches. E5 recovered the missing results. Hybrid tied E5 on this set. This experiment provides no evidence that fusion beat E5 or that any method improved hiring outcomes.

## Does retrieval improve the final CV?

A separate two-case retrospective compared earlier drafts, drafts after editorial review and the same drafts after selective retrieval. Only aggregate observations are reported here.

- In one case the main requirements already had direct evidence. Search stayed off.
- In the other, one of six suggested facts improved a supporting detail. The other five were discarded.
- Neither change altered the author's simulated shortlist decision. The author also reviewed the drafts, so this was a self-review with familiar inputs.

The private examples are excluded. This small exercise helps explain why search is selective. It cannot establish a general quality or speed improvement. For a stronger comparison, freeze the inputs, separate editorial changes from retrieval changes, measure total elapsed time and use independent reviewers who cannot see the labels.
