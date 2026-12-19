"""Check both one-page PDFs against the application JSON and offline editor."""
import json
from pathlib import Path
import subprocess
import sys
import pymupdf as pdf

ROOT = Path(__file__).resolve().parents[1]
# Use the shipped code, never execute a script from the supplied editor.
PLAN = """
const fs=require('node:fs');
const {parseCV,embedded,compose}=require('./src/engine.cjs');
const {loadPage}=require('./scripts/build.cjs');
const file=process.argv[1];
const cv=parseCV(fs.readFileSync(file+'.json','utf8'));
const html=fs.readFileSync(file+'.html','utf8');
const assets=embedded(loadPage(),'assets');
const assert=require('node:assert/strict');
assert.deepEqual(embedded(html,'master'),cv,'Editor data mismatch');
assert.deepEqual(embedded(html,'assets'),assets,'Editor assets mismatch');
const plans=[false,true].map(ats=>{
 const r=compose(cv,assets,ats);
 if(r.problems.length)throw Error(r.problems.join('\\n'));
 const exported=fs.readFileSync(file+(ats?'-ATS':'')+'.pdf');
 if(!exported.equals(Buffer.from(r.bytes)))throw Error('Export does not match the current build');
 return r.wraps;
});
console.log(JSON.stringify({plans,photo:!!cv.photo,right:cv.design?.sidebar==='right'}));
"""


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def inspect(path, plan, ats, photo, right):
    with pdf.open(path) as doc:
        require(len(doc) == 1 and not doc.is_repaired, 'Expected one intact page')
        page = doc[0]
        require(abs(page.rect.width-594.96) < .02 and abs(page.rect.height-841.92) < .02, 'Incorrect page size')
        require(bool(page.get_images()) == (photo and not ats), 'Unexpected portrait')
        rows = {}
        for span in page.get_texttrace():
            require(page.rect.contains(pdf.Rect(span['bbox'])), 'Text outside page')
            for code, _, (x, y), box in span['chars']:
                side = not ats and (x > 404 if right else x < 189)
                require(code not in (0, 0xfffd, 0x200b, 0x25a1), 'Invalid glyph')
                rows.setdefault((side, round(y, 2)), []).append((chr(code), x, box[2], span['size']))
        for row in rows.values():
            row.sort(key=lambda c: c[1])
            for a, b in zip(row, row[1:]):
                if a[0] == ' ' and a[3] < 12:
                    require(-.045 <= (b[1]-a[2])/a[3] <= .222, 'Uneven word spacing')
        for field in plan:
            start, end = field['start'], field['end']
            side = not ats and (start > 404 if right else start < 189)
            for i, line in enumerate(field['lines']):
                y = field['y'] + i*field['lead']
                row = next((v for (s, h), v in rows.items() if s == side and abs(h-y) < .08), [])
                chars = [c for c in row if c[1] >= start-2]
                require(''.join(c[0] for c in chars) == line, f'Text mismatch at {y:.1f} pt')
                require(abs(chars[0][1]-start) < .55 and chars[-1][2] <= end+.55, f'Indent or overflow at {y:.1f} pt')
                if field['justify'] and i+1 < len(field['lines']):
                    require(abs(chars[-1][2]-end) < .55, f'Uneven right edge at {y:.1f} pt')
        for link in page.get_links():
            require(page.rect.contains(link['from']) and page.get_textbox(link['from']+(-1,-3,1,3)).strip(),
                    'Link outside its label')
        print(f'PASS {path.name} | one page | {len(plan)} wrapped fields | {len(page.get_links())} links')


if __name__ == '__main__':
    require(len(sys.argv) == 2, 'Usage: python scripts/verify.py output/sample.pdf')
    stem = str(Path(sys.argv[1]).resolve().with_suffix(''))
    data = json.loads(subprocess.check_output(['node', '-e', PLAN, stem], cwd=ROOT))
    for ix, suffix in enumerate(['.pdf', '-ATS.pdf']):
        inspect(Path(stem+suffix), data['plans'][ix], bool(ix), data['photo'], data['right'])
