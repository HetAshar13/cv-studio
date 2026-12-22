# CV Studio 9.1

**A CV writing skill with optional local retrieval.** Compare full-profile drafting, keyword search and multilingual semantic search. Keep the final wording under the applicant’s control.

[Try retrieval](docs/retrieval.md) · [Benchmark and rollout rules](docs/evaluation.md) · [Run the tests](.github/workflows/test.yml)

```mermaid
flowchart LR
  A[Selected sources] --> B[Active profile]
  C[Job requirements] --> F[Full profile draft]
  B --> F
  F --> G[Optional local evidence check]
  G --> D{Verified gain and both layouts fit?}
  D -->|Yes| E[One short insertion]
  D -->|No| H[Original draft]
  E --> I[Check both PDFs and editor]
  H --> I
```

### New in 9.1

The agent writes one CV from the full profile. During review, local BM25 search can flag a missing job-specific detail from a selected entry. A verified addition must preserve the baseline wording, the existing numbers and the line count in both layouts. The original wins ties. Ask for “original only” to skip this step. [Review workflow and limits](docs/retrieval.md#default-for-ordinary-applications).

### New in 9.0

- Rank individual achievements using BM25 and optional multilingual E5. Keep source references private.
- Import corrections through the existing record library. Compare difficult drafts and switch back on request.
- Test each role before activation. A clean clone defaults to the full-profile method. No model or API key is needed for the original builder.
- Try the fictional search benchmark with `npm run benchmark` after cloning. The usual application flow follows.


Give Codex or Antigravity your background once. For each vacancy, paste the job description and get a **Signature PDF**, an **ATS PDF**, an **editable HTML copy** and a recommendation on which PDF to submit. Both PDFs use the same facts and fit on one A4 page.

[Set up the skill](#1-set-up-your-workspace) · [Add your profile](#3-add-your-own-profile) · [Tailor a CV](#4-apply-for-a-job) · [Update your background](#5-keep-your-profile-current) · [Browser only](#use-the-editor-without-an-agent) · [Troubleshooting](#troubleshooting)

| Signature | ATS |
|:---:|:---:|
| [![Two columns with optional portrait](docs/demo.png)](docs/demo.png) | [![Single column with linear reading order](docs/demo-ATS.png)](docs/demo-ATS.png) |
| Direct review or a requested photo | Application forms or a photo-free submission |

The examples feature **Riley Chen**, a fictional applicant. Your copy starts without any personal records.

**Already cloned it and want to start immediately?** Open the clone in your local agent, attach your current CV and send the prompt below. You need Node.js 20 or newer. Review the saved profile, then jump to [your first application](#4-apply-for-a-job). For a named shortcut in both apps, follow steps 1 and 2.

> Read and follow ./SKILL.md. Set up my attached CV as private/profile.json using only my information. Initialize the private library if missing and add verified evidence without duplicates. Build both previews in output/base/ and show me any missing details. Keep all personal files local and out of Git.

### What changed in 8.5

- **Simpler ATS header.** The Signature layout keeps the target role. ATS puts contact details directly beneath the name. If one row is too narrow, it breaks between fields. The summary should make the role clear on its own.
- **Shorter links.** Use `github.com/username` and `@profile-slug` for compact entries. ATS displays clickable GitHub and LinkedIn labels for recognized addresses. Other text stays visible. Leave unused contact values empty.
- **Thesis headings.** For a confirmed MSc thesis, use `MSc thesis | Topic` in Projects. Importing `Topic | MSc Thesis` moves the label to the front in both layouts and the saved copy. Other degrees, capstones and titles under Education are left alone.
- **Line review.** Open **Review short endings** above the editing fields when it appears. Check Signature and ATS separately. The command-line build reports both layouts. The percentage shows how much of a wrapped field's last line is used. Below 50%, try a shorter phrase or add a verified method, scale or result that matters to the role. These suggestions allow export. A single-word ending or broken spacing still pauses export.

If you already use CV Studio, save your JSON before upgrading. Open that JSON in the new editor and save a new editable copy. Previously downloaded HTML files keep their original code.

## 1. Set up your workspace

Use a local folder for **one applicant**. Review your AI provider’s data handling before sharing personal files. For the agent workflow, install [Git](https://git-scm.com/downloads), [Node.js 20 or newer](https://nodejs.org/en/download) and either Codex or Antigravity. Sign in to your chosen agent. No npm install or separate CV Studio API key is needed. The browser-only editor works without Git or Node.js.

**New clone.** Open PowerShell or a macOS/Linux terminal in the folder where you want to keep your applications. Run the following commands to install CV Studio in a new local workspace.

~~~sh
git clone https://github.com/HetAshar13/cv-studio.git my-cv/.agents/skills/cv-studio
cd my-cv/.agents/skills/cv-studio
node --version
~~~

**Already cloned or downloaded a ZIP?** Choose either route.

- **Named skill in both apps.** Create the folders shown below. Move the entire existing clone or extracted folder into `my-cv/.agents/skills/` and name it `cv-studio`. Keep hidden files, including `.git` and `.gitignore`, and any existing private files together. Open a terminal in `cv-studio`. Check that `SKILL.md` is directly inside it.
- **Use the existing folder.** Open your existing clone as the project in either app. Start each request with “Read and follow `./SKILL.md` in this folder.” Continue with step 3. This works even if the skill picker has no entry.

~~~text
my-cv/                           ← open this folder in the agent
└── .agents/skills/cv-studio/     ← run all remaining terminal commands here
    ├── SKILL.md
    ├── assets/   scripts/   src/
    ├── cv-studio.html
    ├── example.json
    ├── private/                  ← created during setup
    └── output/                   ← created on the first build
~~~

The dot in `.agents` matters. Show hidden folders if needed. Keep this workspace separate from shared code repositories. A single workspace installation can serve both apps.

## 2. Open the skill in your agent

| Agent | Open and invoke |
| --- | --- |
| **Codex** | Open `my-cv` as a local project, or start the Codex CLI from `my-cv`. Start a new chat. Type `$cv-studio` and select the skill. In the CLI or IDE extension, `/skills` also lists skills. If your desktop picker uses `@`, choose `cv-studio` there. [Codex skill guide](https://developers.openai.com/codex/skills/) |
| **Antigravity** | Open `my-cv` as a local workspace. In the Antigravity App, type `/cv-studio` in the message box. In the standalone IDE, check **Customizations** for active skills and ask the agent to “Use the cv-studio skill.” [Antigravity skill guide](https://antigravity.google/docs/skills/) |

**Check the connection.** After selecting the skill, send this in the chat.

> Tell me which SKILL.md you loaded and whether scripts/build.cjs exists relative to it. Check my Node version. Do not generate a CV yet.

For the named installation, the path should end in `cv-studio/SKILL.md`. In the prompts below, paths are relative to that file. If you use both apps, point them at the same workspace to keep a single profile.

## 3. Add your own profile

**The easiest route is to give the agent your current CV.** You do not need to write JSON.

**1. Initialize the library.** In the terminal inside `cv-studio`, run the following once. If `private/records.json` already exists, skip `init` and run only `list`.

~~~sh
node scripts/profile.cjs init
node scripts/profile.cjs list
~~~

**2. Gather your materials.** A new library shows revision 1 with empty lists. Create `private/sources/` and put your current CV there. Optionally add project notes, employment details, courses, certificates or a thesis summary. Without an existing CV, write a text file with your name, preferred contact details, education, dates, roles, contributions, results, tools, languages and links. Remove unnecessary IDs, signatures and confidential information.

**3. Ask the agent to build your profile.** Select the skill as in step 2 or use the direct prompt from step 1, then paste this **one-time setup prompt**. If your agent cannot read ignored folders, attach the relevant files directly or paste their text.

~~~text
Set up my reusable profile for CV Studio. Work from the folder containing
SKILL.md. Read my files in private/sources/ and any attachments. Use
example.json only for its structure. Remove every fictional detail.

Create private/profile.json as my editable base CV. Use only facts I supplied.
Ask me about missing essentials or conflicting dates. Leave optional fields
empty if unknown. Keep a supplied portrait only if I requested it.

Use scripts/profile.cjs to add my verified projects, roles, courses and other
evidence to private/records.json, including relevant details that do not fit
on the base CV. Check existing IDs first and avoid duplicates. Show me what
you saved and what still needs confirmation. Build a preview in output/base/
and check both layouts. Do not edit tracked files, commit or submit anything.
~~~

**4. Check the first preview.** Confirm the name, contact details, dates, links and claims. Check that no demo details remain. Run `node scripts/profile.cjs list` to confirm that the expected entries are active. Ask the agent to save permanent corrections to the base CV and any affected records.

| Local file | What it does |
| --- | --- |
| `private/profile.json` | Your reusable base CV. This is the filename used in these prompts. You or the assistant create it. Open it with **Open JSON** in the editor. |
| `private/records.json` | Optional evidence library with more detail than one CV can hold. The assistant selects relevant active records. The PDF builder does not merge them into the CV automatically. |
| `private/sources/` | Your supporting files. Keep only the material you want your assistant to use. |
| `output/` | Separate files for each application. Editing a generated CV does not update the base profile. |

**Prefer to enter the base CV yourself?** Follow the [browser instructions](#use-the-editor-without-an-agent), then save the downloaded JSON as `private/profile.json`. You can skip the library and ask the agent to use only that file, or ask it to populate the library from your sources later. Never import `records.json` into the editor.

## 4. Apply for a job

Reopen the same local workspace for each new chat. Type `$cv-studio` in Codex or `/cv-studio` in the Antigravity App. If you kept the original clone outside the skills directory, start with “Read and follow ./SKILL.md” instead. Paste the prompt below and replace the bracketed lines. Use the full vacancy text if a job link requires a login.

~~~text
Use my private/profile.json and active records if available. Tailor a fresh
CV to the job below. Keep my base profile unchanged. Check both PDFs and
return the Signature PDF, ATS PDF and editable HTML with a recommendation.
Save the files in a new folder under output/. Flag any gaps in chat.

Application channel: [online portal, direct email or unknown]
Job description: [paste the full vacancy here]
~~~

For example, a build named `Acme-Analyst` produces four files in its destination folder.

- `Acme-Analyst.pdf` is the two-column Signature CV.
- `Acme-Analyst-ATS.pdf` is the single-column CV without a portrait.
- `Acme-Analyst.html` lets you edit that application offline and export it again.
- `Acme-Analyst.json` is the matching private draft for future revisions.

Follow the employer’s instructions first. Send only the selected PDF unless the employer asks for something else. The assistant recommends a version in chat. It does not submit your application or guarantee how a hiring system will parse it.

## 5. Keep your profile current

Select the skill and describe the change in ordinary language. Specify whether the change is permanent or applies only to one job.

| What you want | Example request |
| --- | --- |
| Add | “Add the project in these notes to my permanent records. Save my contribution, results and link.” |
| Correct | “Update the dates of my internship in the library and base CV using this letter.” |
| Skip once | “Leave the volunteer project out of this application only.” |
| Retire | “Retire my delivery dashboard from future CVs and remove it from the base CV.” |
| Restore | “Restore the delivery dashboard so it can be selected again.” |
| Delete | “Delete the dashboard record permanently and remove its details from my base CV.” |

Retiring is reversible. Deleting a record leaves its ID and hashed identifiers to help catch reuse. Old drafts, sources, change files and backups remain until you remove them separately. The command-line builder checks inactive names, aliases and links. The standalone editor cannot see your library.

**Privacy and updates.** The renderer runs locally. Your AI provider may process the information you share. Git ignores `private/` and `output/` in this clone, but those folders are neither encrypted nor backed up by Git. Keep a secure backup before upgrading or moving machines. Never replace the tracked demo with a real CV. In a Git clone, check `git status --short` before updating with `git pull --ff-only`. Reopen the workspace after updating. A fresh clone will need your private files restored separately.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Skill missing | Open the parent `my-cv` folder. Check for an extra level such as `cv-studio/cv-studio-main/SKILL.md`. Start a new chat or restart the app. Use the direct `SKILL.md` prompt in step 1 if needed. |
| Agent sees the fictional applicant | Point it to the correct `private/profile.json`. Check the skill path for a second installation. Never submit the sample. |
| Node or script not found | Run `node --version` in the agent terminal. Use Node 20+ and the directory containing `SKILL.md` and `scripts/`. Restart the app after installing Node. |
| Empty library or stale revision | Run `node scripts/profile.cjs list`. Ask the agent to reread the active records and prepare changes against the current revision. Initialization alone does not import a CV. |
| Export paused | Reword the flagged line, shorten a long field or regroup related skills. Save the editable copy while revising. Recheck both layouts. |
| Output already exists | Choose a fresh name or folder, such as `output/Acme-Analyst-v2/`. The builder protects earlier applications. |

## Use the editor without an agent

![CV Studio offline editor showing the fictional demo and PDF preview](docs/editor.png)

1. Open the local **cv-studio.html** in Chrome or Edge. On GitHub, download and extract the ZIP first. The file works offline.
2. Select **Name & profile**, then **Contact**. Replace the sample name, headline, summary and every contact field. The default portrait shows your initials. To add a photo, choose a square RGB JPEG up to 300 KB with location and camera metadata removed.
3. Visit Education, Experience, Projects, Languages, Certificates and Skills. Replace or remove every fictional entry. Select text and press Ctrl+B for emphasis. Use **Customize design** only if you want to change the font, scale, color, sidebar or section order.
4. Set the export filename to `profile`. Click **Save JSON** and **Save editable copy**. Check your browser’s downloads. To reuse this profile with the skill, place `profile.json` in the clone’s `private/` folder. Choose **Open JSON** to reload it later.
5. Check the preview and choose **Signature → Export PDF**, then **ATS → Export PDF**. The downloaded HTML and JSON include your details and any portrait. Keep them private.

## Command-line reference

The assistant can run these commands for you. To build a draft yourself, run the following from the clone root. Use the first command for a fictional demo or the second for your own saved base CV.

~~~sh
node scripts/build.cjs example.json output/sample.pdf
node scripts/build.cjs private/profile.json output/my-cv.pdf
~~~

Both layouts justify wrapped body text and keep the last line natural. Bullet continuations line up with the first word. A line break may replace a separator between skills or courses. The builder checks both layouts before writing any files.

### Check the exported pages

For an optional second check, install Python and PyMuPDF. Run the verifier on the Signature PDF, keeping the ATS PDF, HTML and JSON beside it. Change the filename to match your build. Use `python3` if that is how Python is installed.

~~~sh
python -m pip install pymupdf
python scripts/verify.py output/my-cv.pdf
~~~

The verifier compares the files with the current renderer and measures gaps, alignment, links and page bounds. Rebuild older exports into a new destination before using a newer checker.

### Manage records manually

Use `node scripts/profile.cjs active` to see current evidence. To make a change, follow the [change file example](SKILL.md#optional-private-profile-maintenance) and save your own version as `private/change.json` with the current revision. Apply it once and check the result.

~~~sh
node scripts/profile.cjs apply private/change.json
node scripts/profile.cjs list
node scripts/profile.cjs check private/profile.json
~~~

### Profile format

Use [example.json](example.json) as a structural reference. Keep the contact keys and set unused values to empty strings. Leave unused section arrays empty. Use simple HTTPS project links. The six section arrays are education, experience, projects, languages, certificates and skills. Each entry can be edited directly in the browser.

Add an optional `design` object to the top level of your JSON. Each setting is independent.

~~~json
{
  "design": {
    "font": "DejaVu Sans",
    "accent": "#21435D",
    "scale": 102,
    "sidebar": "right",
    "main": ["experience", "projects", "education"],
    "side": ["skills", "languages", "certificates"]
  }
}
~~~

- Choose Karla, DejaVu Sans or DejaVu Serif. The embedded subsets cover Latin text and common symbols. Unsupported glyphs produce a message.
- Use integer text scaling from 95 to 105 and a six-digit hex color dark enough for white lettering.
- Order each group with its three keys exactly once. The ATS version stays single-column.
- A supplied JPEG is embedded as-is in the Signature PDF, JSON and HTML.
- Both layouts target one A4 page. Shorten text when a field or page overflows. Preview both PDFs before submitting one.

## Development

~~~sh
node scripts/build.cjs --demo
node --test
~~~

The first command regenerates the checked-in editor from the fictional example. After changes to the renderer or HTML template, regenerate the editor before running the tests. No npm dependencies are needed.

| Path | Purpose |
| --- | --- |
| `src/engine.cjs` | Shared validation, text measurement, line breaking, PDF rendering and editor serialization |
| `src/editor.html` | Offline editing controls, undo, redo, previews and downloads |
| `assets/fonts.json` | Embedded typefaces and glyph metrics |
| `scripts/build.cjs` | Command-line exports and demo generation |
| `scripts/profile.cjs` | Optional local evidence management and inactive record checks |
| `scripts/verify.py` | Optional inspection of both exported PDFs |
| `test/` | Rendering, input validation, privacy and file protection tests |

The sample profile is fictional. Never replace the committed example or demo with personal information. Review staged files before pushing.

## License

CV Studio is available under the [MIT License](LICENSE). The bundled fonts retain their own licenses. See the [Karla](licenses/Karla.txt) and [DejaVu](licenses/DejaVu.txt) notices.
