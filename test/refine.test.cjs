'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { retrievePlan } = require('../scripts/plan.cjs');
const { init, apply } = require('../scripts/profile.cjs');
const { save, digest, read } = require('../scripts/search.cjs');
const { configure } = require('../scripts/retrieve.cjs');
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prewrite-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'private', 'records.json');
  const op = (id, text, kind = 'project') => ({
    action: 'add',
    id,
    fields: {
      kind,
      title: id,
      keywords: ['Azure'],
      scope: 'Exercise',
      source: { type: 'demo' },
      evidence: [text],
    },
  });
  const db = apply(init(dir), {
    revision: 1,
    operations: [
      op(
        'orders',
        'Implemented a dimensional model in SQL for invoicing. Defined fact and dimension tables.'
      ),
      op('desk', 'Supervised store openings, checked stock and resolved checkout issues.', 'experience'),
      op(
        'learn',
        'Trained logistic regression classifiers for customer classification on labeled messages.'
      ),
      op('labs', 'Used PySpark for a synthetic batch. No production deployment.'),
      op('course', 'Azure Databricks', 'course'),
      op('dashboard', 'Compared supplier volumes in Power BI.'),
    ],
  });
  save(file, db);
  return { dir, file, db };
};
const { inspect, signoff } = require('../scripts/refine.cjs');
function fixture(t) {
  const f = tmp(t);
  save(path.join(f.dir, 'private', 'routing.json'), {
    mode: 'original',
    review: 'selective',
    approved: {},
  });
  const cv = {
    profile: 'Data developer',
    experience: [],
    projects: [{ bullets: ['Designed tables.', 'Created views.'] }],
  };
  const a = {
    posting: 'Dimensional modelling. SQL. Analysis. Excel. Forecasting. One extra.',
    firstLook: 'SQL role',
    revision: 'Move SQL first',
    priorities: ['Dimensional modelling', 'SQL', 'Analysis'].map((phrase, i) => ({
      phrase,
      status: i ? 'direct' : 'weak',
      field: 'projects.0.0',
    })),
  };
  const sign = (after) => ({
    hr: 'Appropriate for job',
    technical: 'Checked reference',
    eligibility: 'No restrictions',
    layout: 'Both verified',
    accepted: [],
    rejected: { 0: 'No stronger evidence' },
    final: digest(after),
  });
  return { ...f, cv, a, sign };
}
test('fully covered review triggers no lexical or embedding search', (t) => {
  const { dir, cv, a, sign } = fixture(t);
  a.priorities[0].status = 'direct';
  a.posting += ' search pre-draft';
  a.trial = 'pre-draft';
  const p = inspect(cv, a, dir);
  assert.equal(p.mode, 'review-only');
  assert.equal(p.rows.length, 0);
  assert.equal(signoff(cv, a, p, cv, sign(cv), dir).checked, true);
});
test('explicit skip, disabled switch and corrupt config never request retrieval', (t) => {
  const { dir, cv, a } = fixture(t);
  assert.equal(inspect(cv, a, dir, { skip: true }).mode, 'review-only');
  configure([dir], 'original');
  assert.equal(inspect(cv, a, dir).mode, 'review-only');
  fs.writeFileSync(path.join(dir, 'private', 'routing.json'), '{oops');
  assert.equal(inspect(cv, a, dir).mode, 'review-only');
});
test('reject invented duties, duplicates and bogus references', (t) => {
  const { dir, cv, a } = fixture(t);
  let x = a.priorities[0];
  for (const phrase of ['Absent', 'SQL']) {
    x.phrase = phrase;
    assert.throws(() => inspect(cv, a, dir));
  }
  x.phrase = 'Excel';
  x.field = 'projects.77.0';
  assert.throws(() => inspect(cv, a, dir));
});
test('ignore secondary issues without a reason, never search eligibility and limit to three', (t) => {
  const { dir, cv, a } = fixture(t);
  a.priorities.push(
    { phrase: 'Excel', status: 'weak' },
    { phrase: 'Forecasting', status: 'eligibility', reason: 'visa' }
  );
  assert.equal(inspect(cv, a, dir, { lexical: true }).rows.length, 1);
  a.priorities.forEach((p) => (p.status = 'weak'));
  a.priorities[3].reason = 'important';
  assert.equal(inspect(cv, a, dir, { lexical: true }).rows.length, 3);
});
test('lexical match needs no model and verifies a grounded revision', (t) => {
  const { dir, cv, a, sign } = fixture(t);
  let calls = 0;
  const p = inspect(cv, a, dir, {
    embed() {
      calls++;
    },
  });
  assert.equal(calls, 0);
  assert.equal(p.mode, 'selective');
  const hit = p.rows[0].top[0];
  assert.equal(hit.record, 'orders');
  const after = structuredClone(cv);
  after.projects[0].bullets[0] = 'Defined fact and dimension tables in SQL.';
  const r = sign(after);
  r.entries = { projects: ['orders'] };
  r.accepted = [
    {
      field: 'projects.0.0',
      text: after.projects[0].bullets[0],
      id: hit.id,
      priority: 0,
      record: 'orders',
      why: 'Shows schema',
      source: 'Checked invoicing schema',
    },
  ];
  assert.equal(signoff(cv, a, p, after, r, dir).changed.length, 1);
  for (const patch of [{ id: 'fake' }, { record: 'desk' }, { priority: 1 }, { text: 'other' }]) {
    assert.throws(() =>
      signoff(cv, a, p, after, { ...r, accepted: [{ ...r.accepted[0], ...patch }] }, dir)
    );
  }
  after.projects[0].bullets[0] += ' 1000 users';
  r.accepted[0].text = after.projects[0].bullets[0];
  r.final = digest(after);
  assert.throws(() => signoff(cv, a, p, after, r, dir), /number/);
});
test('review does not promote training to applied evidence', (t) => {
  const { dir, cv, a } = fixture(t);
  a.posting += ' Azure Databricks';
  a.priorities[0].phrase = 'Azure Databricks';
  const p = inspect(cv, a, dir);
  assert.equal(p.rows[0].training.length, 1);
  assert.equal(p.rows[0].top.length, 0);
});
test('missing embedding backend fails back to manual review', (t) => {
  const { dir, cv, a, sign } = fixture(t);
  a.priorities[0].phrase = 'Forecasting';
  const p = inspect(cv, a, dir, {
    embed() {
      throw Error('offline');
    },
  });
  assert.equal(p.semantic, 'unavailable');
  assert.equal(signoff(cv, a, p, cv, sign(cv), dir).changed.length, 0);
});
test('a stale draft, job, profile or review cannot pass', (t) => {
  const { dir, cv, a, sign, file, db } = fixture(t),
    p = inspect(cv, a, dir);
  for (const change of [
    { ...cv, name: 'new' },
    { ...cv, projects: [] },
  ])
    assert.throws(() => signoff(cv, a, p, change, sign(change), dir));
  assert.throws(() => signoff(cv, { ...a, posting: 'new' }, p, cv, sign(cv), dir));
  assert.throws(() => signoff(cv, a, { ...p, rows: [] }, cv, sign(cv), dir));
  assert.throws(() => signoff(cv, a, p, cv, { ...sign(cv), technical: '' }, dir));
  assert.throws(() => signoff(cv, a, p, cv, { ...sign(cv), rejected: {} }, dir));
  save(file, { ...db, revision: db.revision + 1 });
  assert.throws(() => signoff(cv, a, p, cv, sign(cv), dir));
});

test('selective mode restores only post-draft discovery and leaves trials off', (t) => {
  const { dir, cv, a } = fixture(t);
  configure([dir], 'original');
  configure([dir], 'selective');
  const cfg = read(path.join(dir, 'private', 'routing.json'));
  assert.equal(cfg.mode, 'original');
  assert.equal(cfg.review, 'selective');
  assert.equal(
    retrievePlan({ trial: 'pre-draft', posting: 'SQL', duties: [{ phrase: 'SQL', weight: 3 }] }, dir)
      .method,
    'original'
  );
  const p = inspect(cv, a, dir, { lexical: true });
  assert.equal(p.mode, 'selective');
  assert.ok(!fs.existsSync(path.join(dir, 'private', 'plan-vectors.json')));
});
test('signoff refuses changed ownership and removed prototype qualifiers', (t) => {
  const { dir, cv, a, sign } = fixture(t);
  a.posting += ' PySpark';
  a.priorities[0].phrase = 'PySpark';
  const p = inspect(cv, a, dir, { lexical: true });
  const after = structuredClone(cv);
  after.projects[0].bullets[0] = 'Used PySpark for a batch.';
  const r = sign(after);
  r.entries = { projects: ['labs'] };
  r.accepted = [
    {
      field: 'projects.0.0',
      text: after.projects[0].bullets[0],
      id: p.rows[0].top[0].id,
      priority: 0,
      record: 'labs',
      why: 'Adds batch',
      source: 'Checked demo code',
    },
  ];
  assert.throws(() => signoff(cv, a, p, after, r, dir), /synthetic/);
  r.entries.projects[0] = 'other';
  assert.throws(() => signoff(cv, a, p, after, r, dir), /Wrong entry/);
});

test('a fresh clone can review a supplied CV without any local library', (t) => {
  const { dir, file, cv, a, sign } = fixture(t);
  fs.unlinkSync(file);
  const packet = inspect(cv, a, dir);
  assert.equal(packet.reason, 'no active records');
  assert.equal(signoff(cv, a, packet, cv, sign(cv), dir).checked, true);
  fs.writeFileSync(file, 'not JSON');
  assert.throws(() => inspect(cv, a, dir));
});
test('a project result cannot become a job achievement', (t) => {
  const { dir, cv, a, sign } = fixture(t);
  cv.experience = [{ bullets: ['Designed tables.'] }];
  const p = inspect(cv, a, dir, { lexical: true });
  const next = structuredClone(cv);
  next.experience[0].bullets[0] = 'Designed a dimensional model.';
  const report = sign(next);
  report.entries = { experience: ['orders'] };
  report.accepted = [
    {
      field: 'experience.0.0',
      text: next.experience[0].bullets[0],
      id: p.rows[0].top[0].id,
      priority: 0,
      record: 'orders',
      why: 'Schema',
      source: 'Invoice course',
    },
  ];
  assert.throws(() => signoff(cv, a, p, next, report, dir), /work evidence/);
});
test('the offline example demonstrates retrieval and a reason to abstain', () => {
  const result = require('../scripts/review-demo.cjs').demo();
  assert.deepEqual(result.changed, ['experience.0.0']);
  assert.equal(result.covered, 'no material gap');
});
