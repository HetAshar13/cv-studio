'use strict';
// An agent supplies a review of a finished draft. Job text has no control flags.
const fs = require('node:fs'),
  path = require('node:path');
const { performance } = require('node:perf_hooks');
const { read, digest } = require('./search.cjs');
const { config, version, snapshot } = require('./retrieve.cjs');
const { guard, current } = require('./profile.cjs');
const root = path.resolve(__dirname, '..');
function demand(ok, why) {
  if (!ok) throw Error(why);
}
const text = (x) => typeof x === 'string' && x.trim().length > 0;
const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
function enabled(dir) {
  try {
    const cfg = config(dir);
    return cfg.mode === 'original' && cfg.review === 'selective';
  } catch {
    return false;
  }
}
// A first-time user can review a supplied CV without an evidence library.
// A malformed registry is still an error. Never bypass inactive-record checks.
function library(dir) {
  return fs.existsSync(path.join(dir, 'private', 'records.json'))
    ? current(dir)
    : { revision: 0, projects: [], retired: [], deleted: [] };
}
function fields(cv) {
  const map = new Map([['profile', cv.profile]]);
  for (const group of ['experience', 'projects'])
    cv[group].forEach((item, i) =>
      item.bullets.forEach((value, j) => map.set(group + '.' + i + '.' + j, value))
    );
  return map;
}
function validate(cv, a) {
  const m = fields(cv),
    seen = new Set();
  demand(
    text(cv.profile) && text(a.posting) && a.posting.length <= 40000,
    'Need a complete draft and posting'
  );
  demand(text(a.firstLook) && text(a.revision), 'Record the quick screen and a refinement decision');
  demand(
    Array.isArray(a.priorities) && a.priorities.length >= 3 && a.priorities.length <= 60,
    'Rank at least three outcomes'
  );
  for (const [i, p] of a.priorities.entries()) {
    demand(
      text(p.phrase) &&
        p.phrase.length <= 350 &&
        norm(a.posting).includes(norm(p.phrase)) &&
        !seen.has(norm(p.phrase)),
      'Quote distinct posting phrases'
    );
    seen.add(norm(p.phrase));
    demand(
      ['weak', 'direct', 'transferable', 'gap', 'eligibility', 'training'].includes(p.status),
      'Bad status'
    );
    if (['direct', 'transferable'].includes(p.status) || p.field)
      demand(text(m.get(p.field)), 'Point to an existing proof field');
    demand(i >= 3 || p.status !== 'eligibility', 'Rank outcomes first');
  }
}
function inspect(cv, a, dir = root, options = {}) {
  const start = performance.now();
  validate(cv, a);
  const db = library(dir);
  guard(cv, db);
  const chosen = a.priorities
    .map((p, i) => ({ ...p, i }))
    .filter(
      (p) => ['weak', 'transferable', 'gap', 'training'].includes(p.status) && (p.i < 3 || text(p.reason))
    )
    .slice(0, 3);
  const out = {
    version,
    base: digest(cv),
    audit: digest(a),
    profile: digest(db),
    mode: 'review-only',
    rows: [],
    evidence: {},
  };
  const finish = () => ({ ...out, hash: digest(out), elapsedMs: performance.now() - start });
  if (options.skip || !enabled(dir) || !chosen.length || !db.projects.length) {
    out.reason = options.skip
      ? 'explicit skip'
      : !enabled(dir)
        ? 'disabled'
        : !chosen.length
          ? 'no material gap'
          : 'no active records';
    return finish();
  }
  const job = {
    posting: a.posting,
    duties: chosen.map((p) => ({ phrase: p.phrase, weight: p.i < 3 ? 3 : 2, anchors: p.anchors })),
    semantic: options.lexical !== true,
  };
  const embed = options.embed || ((p) => require('./semantic.cjs').vectors(p, 12000));
  try {
    const result = require('./plan.cjs').collect(job, dir, embed, () => enabled(dir), undefined);
    demand(digest(library(dir)) === out.profile, 'Profile changed');
    out.mode = 'selective';
    out.semantic = result.semantic;
    out.stamp = result.stamp;
    out.rows = result.review.map((r, i) => ({ ...r, priority: chosen[i].i }));
    out.evidence = result.evidence;
  } catch (e) {
    out.reason = 'Search unavailable. Keep reviewed draft and check sources manually.';
    out.error = e.message;
  }
  return finish();
}
function signoff(before, a, packet, after, report, dir = root) {
  const { hash, elapsedMs, ...raw } = packet;
  const db = library(dir);
  demand(
    digest(raw) === hash &&
      version === packet.version &&
      packet.base === digest(before) &&
      packet.audit === digest(a) &&
      packet.profile === digest(db),
    'Mismatched or stale review'
  );
  validate(before, a);
  guard(after, db);
  if (packet.mode === 'selective')
    demand(enabled(dir) && packet.stamp === snapshot(dir).stamp, 'Stale or disabled search');
  demand(
    report.final === digest(after) &&
      ['hr', 'technical', 'layout', 'eligibility'].every((key) => text(report[key])),
    'Review the final CV from both perspectives, including layout and eligibility'
  );
  const prev = fields(before),
    next = fields(after);
  const changes = [...next.keys()].filter((k) => prev.get(k) !== next.get(k));
  const accepted = report.accepted;
  demand(
    Array.isArray(accepted) && changes.length === accepted.length && changes.length <= 2,
    'At most two supported refinements'
  );
  const copy = structuredClone(after);
  for (const key of changes) {
    const [g, i, j] = key.split('.');
    const edit = accepted.find((x) => x.field === key);
    demand(
      edit && text(edit.why) && text(edit.source) && edit.text === next.get(key),
      'Explain and verify each changed field'
    );
    const row = packet.rows.find((r) => r.priority === edit.priority);
    demand(row && row.top.some((h) => h.id === edit.id), 'Use a returned lead and check its source');
    const ev = packet.evidence[edit.id];
    const owner = db.projects.find((x) => x.id === ev.record);
    demand(owner && edit.record === owner.id, 'Wrong source record');
    if (g === 'projects') demand(['project', 'thesis'].includes(owner.kind), 'Expected project evidence');
    if (g === 'experience')
      demand(['experience', 'internship'].includes(owner.kind), 'Expected work evidence');
    if (g === 'profile') copy.profile = before.profile;
    else {
      const entry = copy[g][i];
      demand(
        (entry.link && owner.source.repository === entry.link) ||
          (!entry.link && report.entries?.[g]?.[i] === owner.id),
        'Wrong entry'
      );
      entry.bullets[j] = prev.get(key);
    }
    const numbers = (s) => s.replaceAll(',', '').match(/\b\d+(?:\.\d+)?%?(?:M|K)?\b/g) || [];
    for (const n of numbers(next.get(key)))
      demand(
        numbers(prev.get(key) + ' ' + ev.text).includes(n) || text(edit.conversions?.[n]),
        'Unverified number ' + n
      );
    for (const w of ['synthetic', 'simulated', 'prototype'])
      if (new RegExp('\\b' + w + '\\b', 'i').test(ev.text + ' ' + prev.get(key)))
        demand(new RegExp('\\b' + w + '\\b', 'i').test(next.get(key)), 'Keep ' + w + ' scope');
  }
  demand(digest(copy) === packet.base, 'Unreviewed structural changes. Start from the revised full draft.');
  for (const row of packet.rows)
    demand(
      accepted.some((e) => e.priority === row.priority) || text(report.rejected?.[row.priority]),
      'Record reasons for discarded leads'
    );
  return {
    checked: true,
    method: packet.mode,
    changed: changes,
    final: report.final,
    notice:
      'Manual verification required for meaning, ownership, dates, source quality and interview credibility.',
  };
}
if (require.main === module) {
  try {
    const [op, ...paths] = process.argv.slice(2);
    if (['inspect', 'skip', 'lexical'].includes(op) && paths.length === 3) {
      const packet = inspect(read(paths[0]), read(paths[1]), root, {
        skip: op === 'skip',
        lexical: op === 'lexical',
      });
      fs.writeFileSync(paths[2], JSON.stringify(packet, null, 2), { flag: 'wx', mode: 0o600 });
      console.log(
        JSON.stringify({
          mode: packet.mode,
          reason: packet.reason,
          semantic: packet.semantic,
          queries: packet.rows.length,
          ms: packet.elapsedMs,
        })
      );
    } else if (op === 'check' && paths.length === 5)
      console.log(JSON.stringify(signoff(...paths.map(read))));
    else
      throw Error(
        'Use inspect|skip|lexical draft.json review.json packet.json or check draft.json review.json packet.json final.json report.json'
      );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { inspect, signoff };
