import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { cpus, arch, platform } from 'node:os'
import { examples } from '../examples.mjs'
import { solve } from '../engine.mjs'
import { together } from '../symmetry.mjs'
import { enumerate, match } from './oracle.mjs'
import { reduced } from './baseline.mjs'

const seed = 243907,
  trials = 20000
let state = seed
function order(p) {
  const a = p.choices.map((_, i) => i)
  for (let i = a.length - 1; i; i--) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    const j = Math.floor(((state >>> 0) / 4294967296) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
function sample(p, mode) {
  let hits = 0
  for (let i = 0; i < trials; i++) {
    const a = match(p, mode, mode === 'common' ? [order(p)] : p.seats.map(() => order(p)))
    hits += Number(a[0] >= 0 && a[0] === a[1])
  }
  return hits
}
const rows = []
function time(name, func, runs = 1) {
  let val,
    total = 0,
    max = 0
  for (let i = 0; i < runs; i++) {
    const t = performance.now()
    val = func()
    const ms = performance.now() - t
    total += ms
    max = Math.max(ms, max)
  }
  rows.push({ name, runs, meanMs: +(total / runs).toFixed(4), maxMs: +max.toFixed(4) })
  assert(max < 10000)
  return val
}
const tiny = examples[1].profile,
  p = examples[0].profile,
  stress = examples[3].profile
const samples = []
for (const mode of ['common', 'separate']) {
  time(mode + ' tiny brute', () => enumerate(tiny, mode), 500)
  time(mode + ' tiny solver', () => solve(tiny, mode), 500)
  const result = time(mode + ' six solver', () => solve(p, mode), 3)
  const counts = time(
    mode + ' six reference',
    () => (mode === 'common' ? enumerate(p, mode) : reduced(p).counts),
    3,
  )
  assert.deepEqual(
    counts,
    new Map(result.outcomes.map((o) => [o.assignment.join(), BigInt(o.ways)])),
  )
  const { lower, total } = together(result, 0, 1)
  const hits = []
  time(mode + ' six sample', () => hits.push(sample(p, mode)), 3)
  samples.push({
    mode,
    hits,
    trials,
    absoluteError: hits.map((n) => Math.abs(n / trials - Number(lower) / Number(total))),
  })
  for (const grouped of [false, true]) {
    const r = time(mode + ' twelve ' + (grouped ? 'grouped' : 'plain'), () =>
      solve(stress, mode, 10000, grouped),
    )
    assert.equal(r.exact, grouped)
  }
}
const hard = JSON.parse(readFileSync(new URL('../results/late-tiers.json', import.meta.url)))
const incomplete = time('separate twelve late tiers', () => solve(hard, 'separate', 10000, true))
assert(!incomplete.exact)
const lateTiers = {
  families: incomplete.outcomes.length,
  knownAssignments: incomplete.outcomes.reduce((s, o) => s + o.copies, 0),
  unresolvedFraction: Number(incomplete.unresolved) / Number(incomplete.total),
}
const peakKiB = process.resourceUsage().maxRSS
assert(peakKiB < 512 * 1024)
console.log(
  JSON.stringify(
    {
      node: process.version,
      os: platform(),
      arch: arch(),
      cpu: cpus()[0].model,
      peakKiB,
      seed,
      lateTiers,
      samples,
      rows,
    },
    null,
    2,
  ),
)
