# CV Studio

[![Tests](https://github.com/HetAshar13/cv-studio/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/HetAshar13/cv-studio/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-21676c)](LICENSE)

**One job description, two one-page PDFs and an offline editor.** CV Studio is a skill for Codex and Antigravity. Give the agent a base CV and project notes once. For each vacancy, it selects evidence, drafts the CV, checks it from a recruiter’s and a technical lead’s perspective, and recommends which PDF to send.

[Get started](#get-started) · [Setup guide](docs/setup.md) · [How retrieval works](docs/retrieval.md) · [Test results](docs/evaluation.md)

<table>
<tr><th>Signature · two columns</th><th>ATS · single column</th></tr>
<tr>
<td width="50%"><img src="docs/demo.png" alt="Fictional data analyst CV with a teal sidebar and two columns"></td>
<td width="50%"><img src="docs/demo-ATS.png" alt="The same fictional CV in a single column with a compact header"></td>
</tr>
</table>

The [fictional example](example.json) uses the same content in both layouts. The editor exports both PDFs from one draft, with embedded fonts and checks for overflow, awkward wrapping and excessive word spacing.

## Get started

**Try the editor** by [downloading the ZIP](https://github.com/HetAshar13/cv-studio/archive/refs/heads/main.zip), extracting it and opening `cv-studio.html` locally. Switch layouts, edit a bullet and export a PDF. The editor works offline without an account.

<details>
<summary>Preview the offline editor</summary>

![Editing a fictional CV with the PDF preview beside it](docs/editor.png)

</details>

**Tailor a CV with an agent** using Git and Node.js 20+. Run these commands in a new workspace location. The basic workflow needs no npm install or separate API key.

```sh
git clone https://github.com/HetAshar13/cv-studio.git my-cv/.agents/skills/cv-studio
cd my-cv/.agents/skills/cv-studio
node scripts/profile.cjs init
```

1. Open `my-cv` in Codex or Antigravity. Select `$cv-studio` in Codex or `/cv-studio` in Antigravity. If the picker is unavailable, ask the agent to read `.agents/skills/cv-studio/SKILL.md`.
2. Attach your current CV and any supporting notes. Ask **“Create my private profile and evidence library using only these files. Show me the first draft and flag anything uncertain.”**
3. Check the preview. For each application, paste the vacancy and ask **“Tailor my CV for this job. Give me both PDFs, the editable HTML and your recommendation.”**

The [step-by-step guide](docs/setup.md) covers profile changes, photos, styling, command-line builds and troubleshooting. Your agent writes the content. The standalone editor and renderer format what you provide.

## How v9.3 reviews a draft

The agent starts from the full profile. It checks the opening, eligibility, strongest achievements and supporting evidence before deciding whether a search would improve the draft. **Selective retrieval-augmented generation (RAG)** is optional.

```mermaid
flowchart TD
    A["Full profile + job description"] --> B["Draft and review the CV"]
    B --> C{"Important evidence missing?"}
    C -->|No or search off| F["Keep the reviewed draft"]
    C -->|Yes| D["Search up to 3 gaps in local records"]
    D --> E{"Stronger, source-backed detail?"}
    E -->|No| F
    E -->|Yes| G["Revise up to 2 fields"]
    F --> H["Check both layouts and export"]
    G --> H
```

**Use RAG** when project notes contain details missing from the draft, or when the vacancy describes a skill in different words. **Skip it** when the draft already demonstrates the main requirements, the evidence library is empty, or you only want a layout change. A missing qualification stays a gap.

For example, the fictional demo turns “Checked parcel scans” into “Checked for duplicate tracking numbers before the daily refresh.” The second pass sees direct evidence and skips search. Try it without a model or personal files.

```sh
npm run review-demo
```

To enable selective search after adding your own records, run `node scripts/retrieve.cjs mode selective`. To switch it off, run `node scripts/retrieve.cjs mode original`. Both modes keep the full-profile review.

## Engineering and evaluation

The search layer checks exact terms and related concepts first. For unresolved questions, an optional local **multilingual E5** model ranks facts by meaning. **Reciprocal rank fusion** combines the keyword and embedding rankings. The writing agent checks likely matches against their sources and can reject every suggestion.

| Check | Result |
| --- | --- |
| Automated suite with the optional model | 67 passed |
| Default offline suite | 66 passed, 1 model test skipped |
| Expected fact ranked first on 10 fictional queries | BM25 5/10 · E5 10/10 · Hybrid 10/10 |
| Sample exports | Both PDFs verified as one page |

E5 and hybrid search tied on this small development set. The benchmark measures retrieval accuracy. It cannot predict interviews or establish that a CV improved.

[Architecture and trade-offs](docs/retrieval.md) · [Reproduce the results](docs/evaluation.md) · [Agent review protocol](docs/review.md) · [Implementation](scripts/refine.cjs)

## Privacy and license

Keep applicant files in `private/` and builds in `output/`. Git ignores both folders. They remain readable on your machine. The optional embedding model runs locally after setup. Your agent provider may process the text and files you share. Review every claim before sending a PDF. CV Studio does not submit applications.

[MIT license](LICENSE) · [Karla license](licenses/Karla.txt) · [DejaVu license](licenses/DejaVu.txt)
