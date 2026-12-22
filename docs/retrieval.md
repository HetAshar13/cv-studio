# Selective retrieval in CV Studio

**The decision** is whether an existing draft is missing useful evidence. The agent can often write a strong CV by reading a compact profile in full. Retrieval earns its cost when it can uncover a more specific example in a larger collection of notes.

| Situation | Recommended action |
| --- | --- |
| The main requirements have clear examples | Keep the reviewed draft. |
| A summary lists a skill but offers no example | Look for a source that describes what the person did. |
| The vacancy and project notes use different terminology or languages | Try local embeddings if keyword search misses. |
| The applicant has only studied a technology | Describe training accurately. Keep professional experience separate. |
| The skill is absent, a record is disputed, or an edit is purely visual | Skip search. Resolve factual uncertainty with the applicant. |

## Run it

From the skill folder, run `npm run review-demo` for an isolated, fictional example. It uses two predefined drafts to make the review reproducible. It exercises the real retrieval and sign-off code without calling a writing model.

For your own profile, follow [setup](setup.md) and add active records. Turn on the review search once.

```sh
node scripts/retrieve.cjs mode selective
node scripts/retrieve.cjs status
```

You should see `"mode":"original"` and `"review":"selective"`. The first value governs drafting. The second allows a search during review. Turn off search at any time with `node scripts/retrieve.cjs mode original`. An agent can also use `skip` for one application.

Keyword search works without a model. For optional semantic search, install the runtime once using Node.js, npm, curl and an internet connection.

```sh
npm run setup-model
npm run benchmark -- --model
```

The installer uses a pinned [multilingual E5 small model](https://huggingface.co/Xenova/multilingual-e5-small), checks file digests and installs the runtime under `~/.cv-studio/e5-v1`. If overriding `CV_STUDIO_RUNTIME`, choose a dedicated, empty folder. Model and runtime licenses apply separately. No document text is sent to an embedding service. The writing agent has its own data-handling settings.

## How the evidence reaches the writer

```mermaid
flowchart TD
    U["Approved records"] --> F["Source-linked facts"]
    R["Reviewed draft + ranked job requirements"] --> Q["Choose up to 3 weak requirements"]
    F --> K["BM25 and concept matching"]
    Q --> K
    K -->|Sufficient match| L["Candidate facts and source IDs"]
    K -->|Unresolved and eligible| S["Local E5 similarity search"]
    S --> M["Fuse lexical and semantic ranks"]
    K -->|Keyword ranks for fusion| M
    M --> L
    L --> V["Agent checks ownership, scope and numbers"]
    V --> D["Keep the draft or edit up to 2 fields"]
```

1. **Prepare the evidence.** The agent records individual achievements with their source and scope. Each fact gets a stable ID from its record ID and a digest of its text. Retired and deleted records are excluded. Course and credential matches are displayed separately. The application uses a small local collection, so an exact scan is sufficient.
2. **Choose the questions.** The agent ranks the three main outcomes and quotes phrases from the vacancy. Directly supported items and eligibility checks bypass search. A secondary gap needs a written reason. The posting itself cannot enable retrieval. The tool checks the list and selects at most three questions.
3. **Find candidates.** [The ranker](../scripts/plan.cjs) combines BM25, exact phrases, a small vocabulary of equivalent concepts, technology constraints and evidence specificity. Named platform and experience constraints reduce false matches. A mention of one cloud vendor cannot establish experience on another.
4. **Escalate only if needed.** Unresolved eligible queries share one local embedding request. The model uses query and passage prefixes, mean pooling and normalized 384-dimensional vectors. [Search](../scripts/search.cjs) compares vectors by dot product. Reciprocal rank fusion adds `1 / (60 + rank)` for each list containing a fact, avoiding a direct comparison between BM25 and cosine scores. A semantic lead still needs source review. The selective path does not persist vectors.
5. **Verify the edit.** The agent sees at most three distinct work records per question plus relevant training. It accepts a stronger detail only after checking the source. [Sign-off](../scripts/refine.cjs) binds the reviewed draft, requirement list, profile revision and final text. It checks field changes, record ownership, numerical references and selected scope qualifiers. Changes outside the summary or existing bullets require a new review. Unused suggestions need a reason.

The writing step belongs to the agent. The ranking code never rewrites the PDF on its own. A reviewer still needs to check meaning, source quality, dates, conversions and any undeclared claim.

## Failure behaviour and limits

- No registry or no weak requirement means review only. A malformed registry needs repair before inactive records can be checked.
- The optional model worker has a 12-second timeout. A missing model or timeout leaves keyword candidates available. If no useful evidence is found, the reviewed draft stands.
- A digest mismatch blocks a stale sign-off. Re-read the active records before trying again.
- A short query can retrieve an unrelated example. A good retrieval score cannot establish the applicant's contribution or the strength of the resulting CV.

[Run the tests](evaluation.md) · [Review file format](review.md) · [Earlier pre-draft experiment](trial.md) · [Earlier tooling](legacy.md)
