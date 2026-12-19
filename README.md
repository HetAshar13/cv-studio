# CV Studio 8.4

Edit a CV once and export two one-page PDFs. The **Signature** layout has a two-column design and an optional portrait. **ATS** gives the same information a single reading order without a photo. Every build includes an editable HTML copy you can reopen offline.

[Open the editor file](cv-studio.html) · [See the example profile](example.json) · [Use the AI skill](SKILL.md)

![CV Studio running offline with an editable profile and live PDF preview](docs/editor.png)

## Start in your browser

1. Download the repository ZIP from **Code → Download ZIP** and extract it. Open **cv-studio.html** in Chrome or Edge. It works offline without an account or package installation.
2. Replace the fictional profile using the section menu. Remove unused entries. Select text and press Ctrl+B or wrap it in `**` to emphasize a result.
3. Choose **Save editable copy** to keep your work in a new HTML file. **Save JSON** produces a smaller profile for later imports and AI-assisted editing.
4. Select **Signature** and choose **Export PDF**. Switch to **ATS** and export again. Check the preview after each change. Long content triggers an overflow warning instead of silently clipping the page.

Use **Customize design** in the section menu to try a different font, adjust text size, switch the sidebar to the right, or move entire sections. **Restore original design** preserves your wording.

| Signature | ATS |
|:---:|:---:|
| [![Two-column CV with a teal sidebar](docs/demo.png)](docs/demo.png) | [![Single-column CV with linear reading order](docs/demo-ATS.png)](docs/demo-ATS.png) |
| Direct review or a requested photo | Form-based applications or a photo-free submission |

Follow the employer’s instructions first. The ATS layout provides readable text in a single column. Actual parsing depends on the system receiving it.

## Spacing checks

Both layouts justify wrapped body text and keep the last line natural. Bullet continuations line up with the first word. Skill lists and coursework can use a line break in place of a separator. When a line would leave a word stranded or spaces would stretch too far, the editor pauses PDF export and identifies the text. Shorten the sentence, add a relevant detail or group related list items differently. JSON and editable HTML can still be saved while you revise.

## Tailor a CV with an AI assistant

Point a file-capable assistant to [SKILL.md](SKILL.md), supply your real profile and paste the job description. In a compatible skill manager, install the entire folder as `cv-studio`, keeping its assets and scripts together. The skill is optional. The editor and command line run independently.

> Use $cv-studio with my profile and the vacancy below. Return both PDFs and editable HTML. Recommend one PDF for this application and tell me why. Keep any gaps in your reply.

The assistant selects evidence and recommends a version. The local renderer handles layout and export. It does not call an AI service. Check the data handling terms of any assistant you choose before sharing your information.

## Optional private records

For repeat applications, ask your assistant to follow the profile instructions in [SKILL.md](SKILL.md). For example, “Add my volunteer project from these notes” or “Retire my delivery dashboard from future CVs.” The local library starts empty. CV Studio ships only a fictional demo.

- Use one checkout per applicant. The assistant can initialize the ignored `private/records.json` with `node scripts/profile.cjs init` and prepare revision-checked changes there.
- A draft includes only the selected evidence. The command-line builder checks for known inactive titles, aliases and repository links. A human or assistant still needs to check paraphrases. The standalone editor cannot read local records.
- Keep private records, change files, photos and exports out of commits. The editor embeds your selected application and any supplied portrait. Only send the intended PDF. Back up the private folder separately from the project. Deleting a record leaves old drafts, change files and backups intact.

## Build from JSON

With Node.js 20 or later, from the project root, run

~~~sh
node scripts/build.cjs example.json output/sample.pdf
~~~

This writes `sample.pdf`, `sample-ATS.pdf`, `sample.html` and `sample.json`. Use a fresh name on each run. Existing exports are protected. For real applications, save your own profile under `private/` and write generated files to `output/`. Both directories are ignored by Git.

### Verify the exported pages

The command-line builder checks both layouts before writing any files. For an additional check of rendered text positions, install Python and PyMuPDF with `python -m pip install pymupdf`, then run

~~~sh
python scripts/verify.py output/sample.pdf
~~~

Keep both PDFs, the HTML and JSON together. The checker compares them with the current renderer, then measures word gaps, wrapped lines, indents, links and page bounds in both PDFs. It runs locally. Rebuild older exports before using a newer version of the checker.

### Profile format

Start with [example.json](example.json). Keep the contact keys and set unused values to empty strings. Leave unused section arrays empty. Use simple HTTPS project links. The six section arrays are education, experience, projects, languages, certificates and skills. Each entry can be edited directly in the browser.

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
- The signature uses initials by default. Select a square RGB JPEG up to 300 KB in **Name & profile** to replace them. Remove location and camera metadata first. The original JPEG bytes travel with the signature PDF, JSON and HTML.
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

The sample profile is fictional. Never replace the committed example or demo with personal information. Review staged files before pushing. The fonts retain their respective [Karla](licenses/Karla.txt) and [DejaVu](licenses/DejaVu.txt) licenses.
