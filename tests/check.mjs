import assert from 'node:assert/strict'
import { solve, replay, audit, event } from '../engine.mjs'
import { together, marginal, family, pairExample } from '../symmetry.mjs'
import { examples } from '../examples.mjs'
import { enumerate, auditWitness } from './oracle.mjs'
import { reduced } from './baseline.mjs'

const modes = ['common', 'separate']
const output = { seed: 713552, checks: 0, profiles: 0, partial: 0 }
function check(profile, mode, reference) {
  const expected = reference ?? enumerate(profile, mode)
  const plain = solve(profile, mode)
  assert(plain.exact)
  assert.deepEqual(
    new Map(plain.outcomes.map((o) => [o.assignment.join(), BigInt(o.ways)])),
    expected,
  )
  const exact = solve(profile, mode, 10000, true)
  assert(exact.exact)
  const mult = new Map()
  for (const o of exact.outcomes) {
    const { key } = family(exact.groups, o.assignment)
    mult.set(key, { ways: BigInt(o.ways) / BigInt(o.copies), copies: o.copies })
    auditWitness(profile, mode, o)
  }
  for (const [tag, ways] of expected) {
    const { key } = family(exact.groups, tag.split(',').map(Number))
    assert.equal(mult.get(key).ways, ways)
    mult.get(key).copies--
  }
  for (const v of mult.values()) assert.equal(v.copies, 0)
  const short = solve(profile, mode, 3, true)
  if (!short.exact) output.partial++
  function compare(fn, ...args) {
    const exp = fn(plain, ...args)
    assert.deepEqual(fn(exact, ...args), exp)
    const low = fn(short, ...args)
    assert(BigInt(low.lower) <= BigInt(exp.lower) && BigInt(low.upper) >= BigInt(exp.upper))
    output.checks++
  }
  for (let i = 0; i < profile.choices.length; i++) {
    for (let j = -1; j < profile.seats.length; j++) compare(marginal, i, j)
    for (let k = 0; k < i; k++) compare(together, i, k)
  }
  for (const r of [plain, exact, short])
    for (let i = 0; i < profile.choices.length; i++)
      for (let k = 0; k < i; k++) {
        const w = pairExample(r, i, k)
        const known = BigInt(together(r, i, k).lower) > 0n
        assert.equal(!!w, known)
        if (w) {
          auditWitness(profile, mode, w)
          assert(w.assignment[i] >= 0 && w.assignment[i] === w.assignment[k])
          output.pairReplays = (output.pairReplays ?? 0) + 1
        }
      }
  output.profiles++
}
let state = output.seed
const rand = (n) =>
  Math.floor(((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296) * n)
for (let i = 0; i < 150; i++) {
  const n = 3 + rand(2)
  const seats = [rand(4), rand(3)]
  const choices = Array.from({ length: n }, () => (rand(2) ? [0, 1] : [1, 0]))
  const tiers = seats.map(() => choices.map(() => rand(2)))
  for (const k of i % 2 ? [1] : n === 4 ? [1, 3] : [1, 2]) {
    choices[k] = choices[k - 1].slice()
    for (const row of tiers) row[k] = row[k - 1]
  }
  for (const mode of modes) check({ choices, tiers, seats }, mode)
}
const six = examples[0].profile
check(six, 'common')
const { counts, classes } = reduced(six)
check(six, 'separate', counts)
output.classes = classes
output.same = modes.map((mode) => {
  const r = solve(six, mode)
  let sum = 0n
  for (let j = 0; j < 3; j++)
    sum += BigInt(marginal(r, 0, j).lower) * BigInt(marginal(r, 1, j).lower)
  const p = together(r, 0, 1)
  assert(BigInt(p.lower) * BigInt(r.total) !== sum)
  return {
    mode,
    ...p,
    independentNumerator: String(sum),
    independentDenominator: String(BigInt(r.total) ** 2n),
  }
})

// Featherstone and Niederle, p.12. Average over eight equally likely profiles.
const ranks = [0, 0, 0]
for (let mask = 0; mask < 8; mask++) {
  const choices = [0, 1, 2].map((i) => (mask & (1 << i) ? [1, 0] : [0, 1]))
  const r = solve(
    {
      choices,
      seats: [1, 1],
      tiers: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    'common',
  )
  for (const { assignment, ways } of r.outcomes) {
    const rank = assignment[0] === -1 ? 2 : choices[0].indexOf(assignment[0])
    ranks[rank] += Number(ways)
  }
}
assert.deepEqual(ranks, [24, 8, 16])
output.rankCounts = ranks

const big = examples[3].profile
output.stress = modes.map((mode) => {
  const raw = solve(big, mode),
    compact = solve(big, mode, 10000, true)
  assert(!raw.exact && compact.exact)
  assert.equal(compact.outcomes[0].copies, 7484400)
  assert.equal(compact.outcomes.length, 1)
  assert.equal(BigInt(together(compact, 0, 1).lower) * 11n, BigInt(compact.total))
  assert.equal(BigInt(marginal(compact, 0, 1).lower) * 6n, BigInt(compact.total))
  assert.throws(() => event(compact, (a) => a[1] === 0))
  const per = BigInt(compact.total) / 7484400n
  for (const o of raw.outcomes) assert.equal(BigInt(o.ways), per)
  return {
    mode,
    total: raw.total,
    rawNodes: raw.nodes,
    rawKnown: raw.outcomes.length,
    compressedNodes: compact.nodes,
    represented: compact.outcomes[0].copies,
  }
})
const empty = { seats: [0], choices: [[], []], tiers: [[0, 0]] }
assert.deepEqual(replay(empty, 'common', [[0, 1]]).steps, [])
const invalid = [
  null,
  [],
  {},
  { ...empty, names: [] },
  { ...empty, choices: [[], [1]] },
  { ...empty, choices: [[0, 0], []] },
  { ...empty, seats: [-1] },
  { ...empty, seats: [13] },
  { ...empty, seats: [1.5] },
  { ...empty, tiers: [[1]] },
  { ...empty, tiers: [[0, 10]] },
  { ...empty, tiers: [[0, '1']] },
  { ...empty, choices: [[]] },
  { ...empty, choices: Array(13).fill([]) },
]
for (const input of invalid) assert.throws(() => solve(input, 'common'))
for (const budget of [0, -1, 0.5, 50001, Infinity])
  assert.throws(() => solve(empty, 'common', budget))
assert.throws(() => solve(empty, 'other'))
assert.throws(() => audit(empty, 'common', { orders: [[0, 0]], assignment: [-1, -1] }))
assert.throws(() => audit(empty, 'common', { orders: [[0, 1]], assignment: [0, -1] }))
output.invalidInputs = invalid.length + 8
console.log(JSON.stringify(output, null, 2))
