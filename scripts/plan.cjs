'use strict';
// Shared evidence ranking for the selective review and the opt-in pre-draft trial.
const fs = require('node:fs'),
  path = require('node:path');
const { performance } = require('node:perf_hooks');
const { terms, bm25, digest, read, search } = require('./search.cjs');
const { snapshot, config, version } = require('./retrieve.cjs');
const { guard } = require('./profile.cjs');
const root = path.resolve(__dirname, '..');
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
const norm = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('**', '')
    .replace(/[^\p{L}\d+#]+/gu, ' ')
    .trim();
const contains = (s, key) => (' ' + norm(s) + ' ').includes(' ' + norm(key) + ' ');
const ignore = new Set(
  'data models model development design including management experience working build built implement quality skills process processing experience reporting approach system systems tools using technology technologies business software solutions support engineering teams engineering projects strong excellent knowledge development building processes years technical developing ability-based develop performance work analysis team techniques skills analytics'.split(
    ' '
  )
);
const tokens = (s) => [...new Set(terms(s).filter((w) => !ignore.has(w) && !/^\d+$/.test(w)))];
// Narrow equivalents for discovery. A match never licenses a different vendor or institution.
const relations = [
  [
    'technical support',
    'help desk troubleshooting',
    'resolved technical issues',
    'technical troubleshooting',
  ],
  ['financial statement analysis', 'financial statements', 'financial statement comparison'],
  ['interface design', 'component interfaces', 'external interface requirements'],
  ['requirements analysis', 'requirements work', 'requirements specification'],
  ['identity verification', 'verified candidate identities'],
  ['peer benchmarking', 'peer benchmarks', 'peer comparison'],
  ['data visualization', 'data visualisation', 'power bi dashboard', 'seaborn heatmaps'],
  [
    'dimensional modelling',
    'dimensional modeling',
    'dimensional model',
    'fact and dimension tables',
    'star schema',
  ],
  ['supervised learning', 'supervised classification', 'logistic regression', 'logistic regressions'],
  ['unsupervised learning', 'unsupervised models', 'isolation forest', 'local outlier factor'],
  ['deduplication', 'duplicate handling', 'duplicate keys', 'duplicate alerts'],
  ['data lineage', 'source hashes', 'sha 256 lineage'],
  ['medallion architecture', 'medallion lakehouse'],
  ['feature engineering', 'feature construction', 'rolling features'],
  ['retrieval augmented generation', 'rag'],
  ['apache spark', 'pyspark'],
  ['postgresql', 'postgres'],
  ['exploratory data analysis', 'eda'],
  ['continuous integration', 'ci'],
  ['experiment tracking', 'versioned configurations'],
  ['semantic search', 'vector search'],
];
const platforms = [
  'azure databricks',
  'azure data factory',
  'azure devops',
  'data lake storage',
  'adls',
  'key vault',
  'unity catalog',
  'databricks jobs',
  'azure',
  'databricks',
  'aws',
  'gcp',
  'microsoft fabric',
  'microsoft purview',
  'power bi',
  'sql server',
  'spark streaming',
  'snowflake',
  'airflow',
  'kafka',
  'mongodb',
  'cosmos db',
  'sagemaker',
  'mlflow',
  'kubernetes',
  'tensorflow',
  'pytorch',
  'langchain',
  'langgraph',
  'llamaindex',
  'docker',
  'dbt',
  'delta lake',
  'oracle',
  'tableau',
  'bigquery',
  'redshift',
  'sap',
  'event hubs',
  'mysql',
];
const safeguards = [
  'data leakage',
  'leakage prevention',
  'hyperparameter tuning',
  'cross validation',
  'model deployment',
  'drift monitoring',
  'fine tuning',
  'production',
  'enterprise',
  'client facing',
];
const context = ['production', 'enterprise', 'deployed', 'deployment', 'client facing', 'fine tuning'];
function clauses(text) {
  return text
    .split(/(?<=[.!?;])\s+/)
    .filter(
      (s) =>
        !/\b(?:unverified|unconfirmed|not|never|cannot|no|avoid|without|unsupported|planned|pending|hypothetical|future work|do not|unavailable|notebook only)\b/i.test(
          s
        )
    );
}
const owner = (x) => x.parent || x.record;
function parse(job) {
  check(
    typeof job.posting === 'string' && job.posting.trim() && job.posting.length <= 40000,
    'Invalid posting'
  );
  check(
    Array.isArray(job.duties) && job.duties.length > 0 && job.duties.length <= 25,
    'Use 1 to 25 atomic duties'
  );
  const duties = job.duties.map((x) => {
    check(
      typeof x.phrase === 'string' &&
        norm(x.phrase) &&
        x.phrase.length <= 350 &&
        contains(job.posting, x.phrase),
      'Quote a short duty from the posting'
    );
    check([1, 2, 3].includes(x.weight), 'Use 3 for core, 2 for required, 1 for desirable');
    const anchors = x.anchors || [];
    check(
      Array.isArray(anchors) &&
        anchors.length <= 4 &&
        anchors.every((a) => typeof a === 'string' && norm(a) && contains(x.phrase, a)),
      'Invalid anchors'
    );
    const must = [
      ...new Set([
        ...anchors,
        ...platforms.concat(context, safeguards).filter((p) => contains(x.phrase, p)),
      ]),
    ];
    return { phrase: x.phrase, weight: x.weight, must, words: tokens(x.phrase) };
  });
  check(new Set(duties.map((x) => norm(x.phrase))).size === duties.length, 'Duplicate duty');
  return duties;
}
function checkConfig(dir) {
  try {
    return config(dir).mode === 'auto';
  } catch {
    return false;
  }
}
function retrievePlan(job, dir = root, embed) {
  if (job.original || job.trial !== 'pre-draft' || !checkConfig(dir)) return { method: 'original' };
  return collect(job, dir, embed, () => checkConfig(dir), path.join(dir, 'private', 'plan-vectors.json'));
}
// The review path reuses ranking only. It cannot change the pre-draft switch.
function collect(job, dir, embed, enabled, cacheFile) {
  const start = performance.now();
  const duties = parse(job),
    { items, db, stamp } = snapshot(dir);
  const applied = items.filter((x) => ['project', 'experience', 'internship', 'thesis'].includes(x.kind));
  const training = items.filter((x) => ['course', 'education', 'credential'].includes(x.kind));
  const texts = applied.map((x) => clauses(x.text).join(' '));
  const lexical = bm25(texts),
    dictionary = texts.map((s) => new Set(tokens(s)));
  const recordMap = new Map(db.projects.map((r) => [r.id, r]));
  const bounded = texts.map((t) => ' ' + norm(t) + ' ');
  const rows = duties.map((d, i) => {
    const groups = relations.filter((g) => g.some((a) => contains(d.phrase, a)));
    const scores = lexical(d.phrase);
    const hits = [],
      supervised = contains(d.phrase, 'supervised'),
      tracking = contains(d.phrase, 'experiment tracking'),
      scoped = context.some((k) => contains(d.phrase, k));
    applied.forEach((f, j) => {
      const s = texts[j],
        present = (k) => bounded[j].includes(' ' + norm(k) + ' ');
      if (!s) return;
      // The same verb can describe a task in a different domain.
      if (
        supervised &&
        !/\b(classification|regression|classifiers?|classifier|learning|training|labels)\b/i.test(s)
      )
        return;
      if (tracking && !/\b(experiments?|models?|inference|evaluation|mlflow)\b/i.test(s)) return;
      const overlap = d.words.filter((w) => dictionary[j].has(w));
      const equivalents = groups.map((g) => g.find(present)).filter(Boolean);
      const exact = present(d.phrase),
        missing = d.must.filter((k) => !present(k));
      const anchored = d.must.some(present);
      if (missing.some((k) => safeguards.includes(k)) && !anchored) return;
      if (!exact && !anchored && !equivalents.length && overlap.length < 2) return;
      if (missing.some((k) => platforms.includes(k)) && !anchored && !equivalents.length) return;
      const limited =
        /\b(?:synthetic|simulated|prototype|research|fixture|demo|virtual internship)\b/i.test(
          f.text + ' ' + (f.scope || '')
        );
      const soft =
        missing.length > 0 || (limited && scoped) || (!exact && !anchored && !equivalents.length);
      const ref = f.ref?.location ? 1 : 0;
      const concrete =
        Number(/\d/.test(s)) +
        Number(
          /\b(?:tested|verified|built|implemented|validated|compared|trained|measured|wrote|designed|developed|checked)\b/i.test(
            s
          )
        );
      const score =
        Number(exact) * 5 +
        Number(anchored) * 3 +
        2 * equivalents.length +
        Math.min(scores[j], 9) / 3 +
        (2 * overlap.length) / Math.max(1, d.words.length) +
        ref * 0.6 +
        concrete * 0.4;
      hits.push({ id: f.id, j, score, missing, equivalents, kind: soft ? 'adjacent' : 'candidate' });
    });
    const courses = training
      .filter((f) =>
        d.must.length ? d.must.every((k) => contains(f.text, k)) : contains(f.text, d.phrase)
      )
      .slice(0, 2);
    return { i, hits, courses };
  });
  // Query embeddings only for unresolved high priorities, once per batch. Do not query
  // around absent hard platform requirements. Semantic hits alone are discovery leads.
  const unresolved = rows
    .filter(
      (r) =>
        duties[r.i].weight >= 2 &&
        !r.hits.some((h) => h.kind === 'candidate') &&
        !duties[r.i].must.some(
          (k) => [...platforms, ...context, ...safeguards].includes(k) && !texts.some((t) => contains(t, k))
        )
    )
    .sort((a, b) => duties[b.i].weight - duties[a.i].weight)
    .slice(0, 6);
  let semantic = 'unneeded',
    semanticMs = 0;
  if (unresolved.length && applied.length && job.semantic !== false) {
    const t = performance.now();
    const file = cacheFile;
    try {
      const ranks = search(
        applied.map((f, j) => ({ ...f, title: '', tags: [], text: texts[j] })),
        unresolved.map((r) => duties[r.i].phrase),
        'hybrid',
        file,
        embed
      );
      ranks.forEach((list, i) => {
        const row = unresolved[i],
          d = duties[row.i];
        for (const [rank, h] of list.slice(0, 4).entries()) {
          const j = applied.findIndex((f) => f.id === h.id);
          if (
            d.must.some((k) => !contains(texts[j], k)) ||
            !texts[j] ||
            h.semantic === null ||
            h.semantic > 5
          )
            continue;
          const existing = row.hits.find((v) => v.id === h.id);
          if (existing) {
            existing.score += 1 / (1 + rank);
            continue;
          }
          row.hits.push({
            id: h.id,
            j,
            kind: 'semantic lead',
            score: 1 / (1 + rank),
            missing: d.must.filter((k) => !contains(texts[j], k)),
            equivalents: [],
          });
        }
      });
      semantic = 'hybrid';
    } catch {
      semantic = 'unavailable';
    }
    semanticMs = performance.now() - t;
  } else if (job.semantic === false) semantic = 'disabled';
  const evidence = {},
    priority = { candidate: 0, adjacent: 1, 'semantic lead': 2 };
  const remember = (f) => {
    const r = recordMap.get(owner(f));
    evidence[f.id] = {
      record: owner(f),
      title: f.title,
      kind: f.kind,
      text: f.text,
      scope: f.scope,
      contribution: f.contribution,
      source: f.ref,
      revision: r?.source?.revision,
      dates: f.dates,
    };
    return f.id;
  };
  const review = rows.map(({ i, hits, courses }) => {
    const d = duties[i],
      seen = new Set(),
      top = [];
    hits.sort((a, b) => priority[a.kind] - priority[b.kind] || b.score - a.score || a.j - b.j);
    for (const h of hits) {
      const f = applied[h.j],
        id = owner(f);
      if (seen.has(id)) continue;
      seen.add(id);
      top.push({
        id: remember(f),
        record: id,
        kind: h.kind,
        missing: h.missing,
        matchedConcepts: h.equivalents,
      });
      if (top.length === 3) break;
    }
    return {
      phrase: d.phrase,
      weight: d.weight,
      anchors: d.must,
      coverage: top[0]?.kind === 'candidate' ? 'review' : 'gap',
      top,
      training: courses.map(remember),
    };
  });
  const portfolio = [],
    remaining = new Set(review.map((_, i) => i));
  for (let k = 0; k < 6; k++) {
    const choices = new Map();
    for (const i of remaining) {
      const d = review[i];
      for (const [rank, h] of d.top.entries())
        if (h.kind === 'candidate') {
          if (!choices.has(h.record)) choices.set(h.record, { record: h.record, gain: 0, duties: [] });
          const p = choices.get(h.record);
          p.gain += d.weight / (rank + 1);
          p.duties.push(i);
        }
    }
    const winner = [...choices.values()].sort((a, b) => b.gain - a.gain)[0];
    if (!winner) break;
    portfolio.push(winner);
    for (const i of winner.duties) remaining.delete(i);
  }
  check(snapshot(dir).stamp === stamp, 'Profile changed during search');
  const plan = {
    version,
    stamp,
    job: digest(job),
    method: 'pre-draft',
    semantic,
    portfolio,
    review,
    evidence,
  };
  if (!enabled()) throw Error('Search disabled during review');
  return { ...plan, check: digest(plan), timings: { totalMs: performance.now() - start, semanticMs } };
}
function verify(cv, plan, job, mapping, dir = root) {
  check(checkConfig(dir), 'Trial disabled');
  const { check: hash, timings, ...payload } = plan;
  check(
    job.trial === 'pre-draft' &&
      !job.original &&
      plan.method === 'pre-draft' &&
      plan.version === version &&
      plan.job === digest(job) &&
      hash === digest(payload),
    'Changed job or plan'
  );
  const { items, stamp, db } = snapshot(dir);
  check(plan.stamp === stamp, 'Stale evidence');
  guard(cv, db);
  const index = new Map(items.map((f) => [f.id, f]));
  check(
    Array.isArray(mapping.coverage) && mapping.coverage.length === plan.review.length,
    'Missing requirement decisions'
  );
  for (const [i, row] of mapping.coverage.entries()) {
    check(
      row.phrase === plan.review[i].phrase &&
        ['direct', 'transferable', 'gap', 'training'].includes(row.kind),
      'Wrong duty'
    );
    if (row.kind === 'gap') continue;
    check(row.ids?.length && row.ids.every((id) => index.has(id)), 'Missing requirement source');
    if (row.kind === 'transferable')
      check(
        row.ids.every((id) =>
          ['project', 'experience', 'internship', 'thesis'].includes(index.get(id).kind)
        ),
        'Training needs separate attribution'
      );
    if (row.kind === 'direct') {
      check(
        row.ids.every((id) => plan.review[i].top.some((h) => h.kind === 'candidate' && h.id === id)),
        'Unconfirmed direct match'
      );
    }
    if (row.kind === 'training')
      check(
        row.ids.every((id) => ['course', 'education', 'credential'].includes(index.get(id).kind)),
        'Wrong training source'
      );
  }
  const fields = new Map([['profile', cv.profile]]);
  for (const group of ['projects', 'experience'])
    for (const [i, e] of cv[group].entries()) {
      const id = mapping.entries?.[group]?.[i],
        record = db.projects.find((x) => x.id === id);
      check(
        record &&
          (group === 'experience' ? ['internship', 'experience'] : ['project', 'thesis']).includes(
            record.kind
          ),
        'Wrong record for ' + e.title
      );
      if (e.link) check(record.source.repository === e.link, 'Wrong repository');
      e.bullets.forEach((text, j) => fields.set(group + '.' + i + '.' + j, text));
    }
  cv.skills.forEach((s, i) => fields.set('skills.' + i, s.detail));
  check(mapping.draft === digest(cv), 'Update the draft fingerprint');
  const links = mapping.links || {};
  for (const [key, text] of fields) {
    if (key.startsWith('skills.')) continue;
    const ids = links[key];
    check(
      Array.isArray(ids) &&
        ids.length &&
        ids.every(
          (id) =>
            index.has(id) && ['project', 'experience', 'internship', 'thesis'].includes(index.get(id).kind)
        ),
      'Missing source at ' + key
    );
    const [g, i] = key.split('.');
    if (g !== 'profile')
      check(
        ids.every((id) => owner(index.get(id)) === mapping.entries[g][i]),
        'Wrong project at ' + key
      );
    for (const n of text.replaceAll(',', '').match(/\b\d+(?:\.\d+)?%?(?:M|K)?\b/g) || []) {
      const source =
        ids
          .map((id) => index.get(id).text)
          .join(' ')
          .replaceAll(',', '')
          .match(/\b\d+(?:\.\d+)?%?(?:M|K)?\b/g) || [];
      check(source.includes(n) || mapping.conversions?.[key]?.[n]?.trim(), 'Check ' + n + ' at ' + key);
    }
    if (ids.every((id) => /\bsynthetic\b/i.test(index.get(id).text)) && /\d/.test(text))
      check(/synthetic/i.test(text), 'Restore synthetic qualifier');
  }
  const added = new Set();
  check(Array.isArray(mapping.phrases), 'List targeted phrases, even if empty');
  for (const { field, phrase, id } of mapping.phrases) {
    const f = index.get(id),
      [g, i] = field.split('.');
    check(
      f &&
        typeof phrase === 'string' &&
        norm(phrase) &&
        fields.has(field) &&
        contains(fields.get(field), phrase) &&
        contains(job.posting, phrase),
      'Unmatched keyword'
    );
    if (g !== 'skills') check(links[field].includes(id), 'Keyword belongs to another claim');
    check(
      ['project', 'experience', 'internship', 'thesis'].includes(f.kind) &&
        clauses(f.text).some((s) => contains(s, phrase)),
      'Missing direct phrase support'
    );
    added.add(field + '|' + norm(phrase));
  }
  let count = 0;
  for (const entry of added) {
    const [k, v] = entry.split('|'),
      str = norm(fields.get(k));
    const sequence = str.trim().split(' '),
      words = v.split(' ');
    for (let i = 0; i < sequence.length; i++)
      if (words.every((w, j) => sequence[i + j] === w)) count += words.length;
  }
  const words = [...fields.values()]
    .map((s) => norm(s).split(' ').filter(Boolean).length)
    .reduce((a, b) => a + b, 0);
  check(count * 100 <= 15 * words, 'Keyword budget exceeded');
  return {
    checked: fields.size,
    declaredWords: count,
    words,
    verifiedLinks: Object.keys(links).length,
    notice: 'Review all claims, scope and undeclared keywords manually.',
  };
}
if (require.main === module) {
  try {
    const [cmd, ...a] = process.argv.slice(2);
    if (cmd === 'trial') {
      const result = retrievePlan(read(a[0]));
      if (a[1]) fs.writeFileSync(a[1], JSON.stringify(result, null, 2), { flag: 'wx', mode: 0o600 });
      else console.log(JSON.stringify(result));
    } else if (cmd === 'fingerprint') console.log(digest(read(a[0])));
    else if (cmd === 'check' && a.length === 4) console.log(JSON.stringify(verify(...a.map(read))));
    else
      throw Error(
        'Use trial job.json, fingerprint cv.json or check cv.json plan.json job.json mapping.json'
      );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { retrievePlan, verify, collect };
