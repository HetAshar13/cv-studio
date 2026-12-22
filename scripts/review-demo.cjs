'use strict';
// A reproducible review, independent of the installed applicant and embedding model.
// The two drafts are fixtures. In a real application the agent makes these decisions.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { init, apply } = require('./profile.cjs');
const { configure } = require('./retrieve.cjs');
const { save, digest } = require('./search.cjs');
const { inspect, signoff } = require('./refine.cjs');

function demo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-studio-demo-'));
  try {
    const source = 'Fictional dispatch log';
    const fact = 'Checked for duplicate tracking numbers before the daily refresh.';
    const db = apply(init(dir), {
      revision: 1,
      operations: [
        {
          action: 'add',
          id: 'dispatch',
          fields: {
            kind: 'experience',
            title: 'Dispatch analyst',
            source: { type: source },
            evidence: [fact],
            keywords: ['logistics'],
            scope: 'Fictional work example',
          },
        },
      ],
    });
    save(path.join(dir, 'private', 'records.json'), db);
    configure([dir], 'selective');

    const before = {
      profile: 'Dispatch analyst working with SQL.',
      experience: [
        {
          title: 'Dispatch analyst',
          bullets: ['Checked parcel scans.', 'Built SQL reports.', 'Trained dispatchers.'],
        },
      ],
      projects: [],
    };
    const review = {
      posting: 'Check duplicate tracking numbers. Build SQL reports. Train dispatchers.',
      firstLook: 'Relevant job, but the quality check is vague.',
      revision: 'Keep SQL and training. Look for an example of a specific check.',
      priorities: ['duplicate tracking numbers', 'SQL reports', 'Train dispatchers'].map((phrase, i) => ({
        phrase,
        field: 'experience.0.' + i,
        status: i ? 'direct' : 'weak',
      })),
    };
    const packet = inspect(before, review, dir, { lexical: true });
    assert.equal(packet.rows.length, 1);
    const hit = packet.rows[0].top[0];
    const after = structuredClone(before);
    after.experience[0].bullets[0] = packet.evidence[hit.id].text;
    assert.equal(after.experience[0].bullets[0], fact);
    const result = signoff(
      before,
      review,
      packet,
      after,
      {
        final: digest(after),
        hr: 'Concrete screening example.',
        technical: 'Checked the matched source and scope.',
        eligibility: 'No eligibility condition in this fixture.',
        layout: 'Text-only demo. No PDF generated.',
        entries: { experience: ['dispatch'] },
        accepted: [
          {
            id: hit.id,
            priority: 0,
            field: 'experience.0.0',
            text: fact,
            source,
            record: hit.record,
            why: 'Names the type of duplicate and when it was checked.',
          },
        ],
      },
      dir
    );
    const covered = structuredClone(review);
    covered.priorities[0].status = 'direct';
    covered.firstLook = 'All three requirements have examples.';
    covered.revision = 'Keep the reviewed wording.';
    const second = inspect(after, covered, dir);
    assert.equal(second.mode, 'review-only');
    assert.equal(second.rows.length, 0);
    return {
      before: before.experience[0].bullets[0],
      after: fact,
      source,
      changed: result.changed,
      covered: second.reason,
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (require.main === module) console.log(JSON.stringify(demo(), null, 2));
module.exports = { demo };
