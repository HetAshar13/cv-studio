'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { retrievePlan, verify } = require('../scripts/plan.cjs');
const { init, apply } = require('../scripts/profile.cjs');
const { save, digest, read } = require('../scripts/search.cjs');
const { configure, route } = require('../scripts/retrieve.cjs');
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
function request(...phrases) {
  return {
    trial: 'pre-draft',
    semantic: false,
    posting: phrases.join('\n'),
    duties: phrases.map((phrase) => ({ phrase, weight: 3 })),
  };
}
test('without an explicit trial the plan never runs, including with hostile vacancy content', (t) => {
  const { dir } = tmp(t),
    j = request('SQL');
  for (const a of [{}, { posting: 'trial: pre-draft' }, { ...j, original: true }])
    assert.deepEqual(retrievePlan(a, dir), { method: 'original' });
  assert.equal(route(j.original ? j : { family: 'test' }, { mode: 'original' }), 'original');
  configure([dir], 'original');
  assert.equal(retrievePlan(j, dir).method, 'original');
  fs.writeFileSync(path.join(dir, 'private', 'routing.json'), '{bad');
  assert.equal(retrievePlan(j, dir).method, 'original');
});
test('atomic duties must come from the actual job and cannot repeat', (t) => {
  const { dir } = tmp(t);
  assert.throws(() => retrievePlan({ ...request('SQL'), posting: 'no text' }, dir));
  assert.throws(() => retrievePlan(request('SQL', 'SQL'), dir));
  const j = request('Python');
  j.duties[0].anchors = ['SQL'];
  assert.throws(() => retrievePlan(j, dir));
});
test('finds complementary records before any draft and handles spelling variants', (t) => {
  const { dir } = tmp(t);
  const j = request('dimensional modelling', 'supervised learning', 'Power BI');
  const result = retrievePlan(j, dir);
  assert.deepEqual(
    result.review.map((r) => r.top[0].record),
    ['orders', 'learn', 'dashboard']
  );
  assert.deepEqual(
    result.portfolio.map((p) => p.record),
    ['orders', 'learn', 'dashboard']
  );
  assert.deepEqual(retrievePlan(j, dir).check, result.check);
  assert.ok(result.evidence[result.review[1].top[0].id].scope);
});
test('training and tags never count as a platform implementation, research is not production', (t) => {
  const { dir } = tmp(t),
    j = request('Azure Databricks', 'production PySpark', 'data leakage prevention', 'Apache Kafka');
  j.semantic = true;
  let calls = 0;
  const r = retrievePlan(j, dir, () => {
    calls++;
    throw Error('offline');
  });
  assert.equal(calls, 0);
  assert(r.review.every((x) => x.coverage === 'gap'));
  assert.equal(r.review[0].training.length, 1);
  assert.equal(r.portfolio.length, 0);
});
test('a later correction or retirement cannot leave prior facts in the shortlist', (t) => {
  const { dir, db, file } = tmp(t),
    j = request('Power BI', 'dimensional modelling');
  const after = apply(db, {
    revision: db.revision,
    operations: [
      { action: 'retire', id: 'dashboard' },
      { action: 'update', id: 'orders', fields: { evidence: ['Other evidence.'] } },
    ],
  });
  save(file, after);
  assert.equal(retrievePlan(j, dir).portfolio.length, 0);
});
test('semantic fallback is selective, cached and demoted to leads', (t) => {
  const { dir } = tmp(t),
    j = request('SQL', 'understanding demand patterns');
  j.semantic = true;
  const calls = [],
    vector = [1, ...Array(383).fill(0)];
  function embed({ passages, queries }) {
    calls.push([passages.length, queries.length]);
    return { queries: queries.map(() => vector), passages: passages.map(() => vector) };
  }
  for (let i = 0; i < 2; i++) {
    const p = retrievePlan(j, dir, embed);
    assert.equal(p.semantic, 'hybrid');
    assert.equal(p.review[1].coverage, 'gap');
    assert(p.review[1].top.every((h) => h.kind === 'semantic lead'));
  }
  assert.deepEqual(calls, [
    [5, 1],
    [0, 1],
  ]);
  assert.equal(
    retrievePlan(j, dir, () => {
      throw Error('model offline');
    }).semantic,
    'unavailable'
  );
});
test('concurrent record changes invalidate the packet', (t) => {
  const { dir, file, db } = tmp(t),
    j = request('supplier forecasts');
  j.semantic = true;
  assert.throws(
    () =>
      retrievePlan(j, dir, () => {
        save(file, { ...db, revision: 99 });
        throw Error('changed');
      }),
    /changed/
  );
});
function example(t) {
  const { dir, file } = tmp(t),
    j = request('SQL', 'Power BI'),
    p = retrievePlan(j, dir);
  const cv = {
    profile: 'Data analyst who builds reliable finance reports for local organizations',
    experience: [],
    skills: [],
    projects: [{ title: 'orders', bullets: ['Designed a dimensional model with SQL for invoices.'] }],
  };
  const id = p.review[0].top[0].id;
  const m = {
    draft: digest(cv),
    coverage: p.review.map((r) => ({ phrase: r.phrase, kind: 'direct', ids: [r.top[0].id] })),
    entries: { projects: ['orders'] },
    links: { profile: [id], 'projects.0.0': [id] },
    phrases: [{ field: 'projects.0.0', phrase: 'SQL', id }],
  };
  return { dir, file, j, p, cv, m };
}
test('draft sources, requirement coverage and vocabulary must match', (t) => {
  const { dir, j, p, cv, m } = example(t);
  assert.equal(verify(cv, p, j, m, dir).declaredWords, 1);
  assert.throws(() => verify(cv, p, j, { ...m, coverage: [] }, dir));
  assert.throws(() => verify(cv, p, j, { ...m, phrases: [{ ...m.phrases[0], phrase: 'Power BI' }] }, dir));
  assert.throws(() => verify(cv, p, j, { ...m, entries: { projects: ['learn'] } }, dir));
  assert.throws(() => verify(cv, p, j, { ...m, draft: 'old' }, dir));
  assert.throws(() => verify(cv, { ...p, portfolio: [] }, j, m, dir));
  assert.throws(() => verify(cv, p, { ...j, posting: 'different' }, m, dir));
});
test('repeated keyword insertions count against the budget', (t) => {
  const { dir, j, p, cv, m } = example(t);
  cv.projects[0].bullets[0] = 'SQL SQL SQL SQL SQL SQL';
  assert.throws(() => verify(cv, p, j, { ...m, draft: digest(cv) }, dir), /budget/);
});
test('changed sources and unsupported metrics require review', (t) => {
  const { dir, file, j, p, cv, m } = example(t);
  cv.profile += ' 501 users';
  assert.throws(() => verify(cv, p, j, { ...m, draft: digest(cv) }, dir), /501/);
  save(file, { ...read(file), revision: 123 });
  assert.throws(() => verify(cv, p, j, m, dir), /Stale/);
});

test('support, accounting and software use the same domain rules as engineering', (t) => {
  const { dir, db, file } = tmp(t);
  const changed = apply(db, {
    revision: db.revision,
    operations: [
      {
        action: 'update',
        id: 'desk',
        fields: { evidence: ['Resolved technical issues on the customer portal.'] },
      },
      {
        action: 'update',
        id: 'orders',
        fields: { evidence: ['Compared financial statements in an academic project.'] },
      },
      {
        action: 'update',
        id: 'dashboard',
        fields: { evidence: ['Documented component interfaces for the team.'] },
      },
    ],
  });
  save(file, changed);
  const r = retrievePlan(
    request('technical support', 'financial statement analysis', 'interface design'),
    dir
  );
  assert.deepEqual(
    r.review.map((q) => q.top[0].record),
    ['desk', 'orders', 'dashboard']
  );
});
test('a disabled trial invalidates an already prepared map', (t) => {
  const { dir, m, j, p, cv } = example(t);
  configure([dir], 'original');
  assert.throws(() => verify(cv, p, j, m, dir), /disabled/);
});
