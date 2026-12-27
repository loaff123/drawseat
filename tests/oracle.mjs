// Exhaustive lottery-order oracle for small profiles. No production matcher,
// order counter, probability or report verifier is used to form expectations.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { solve } from '../engine.mjs'

const indices = (n) => Array.from({ length: n }, (_, i) => i)

// Everyone without a tentative place proposes simultaneously. Only after
// collecting every proposal do programs trim their rosters for the next round.
// Inputs are valid profiles and explicit best-to-worst permutations.
export function match({ choices, seats, tiers }, mode, orders) {
  const held = seats.map(() => [])
  const next = choices.map(() => 0)
  const assignment = choices.map(() => -1)
  for (;;) {
    let proposals = 0
    for (let a = 0; a < choices.length; a++) {
      if (assignment[a] === -1 && next[a] < choices[a].length) {
        held[choices[a][next[a]++]].push(a)
        proposals++
      }
    }
    if (!proposals) return assignment
    held.forEach((pool, p) => {
      const order = orders[mode === 'common' ? 0 : p]
      pool.sort((a, b) => tiers[p][a] - tiers[p][b] || order.indexOf(a) - order.indexOf(b))
      for (const a of pool.splice(seats[p])) assignment[a] = -1
      for (const a of pool) assignment[a] = p
    })
  }
}

// Check stability independently of the proposal sequence. Stability alone
// does not establish applicant optimality, so also reproduce the assignment.
export function auditWitness(profile, mode, { assignment, orders }) {
  const { choices, seats, tiers } = profile
  const students = indices(choices.length)
  assert.equal(orders.length, mode === 'common' ? 1 : seats.length)
  for (const order of orders)
    assert.deepEqual(
      order.toSorted((a, b) => a - b),
      students,
    )
  assert.equal(assignment.length, students.length)
  const rosters = seats.map((_, p) => students.filter((i) => assignment[i] === p))
  rosters.forEach((r, p) => assert(r.length <= seats[p], 'capacity exceeded'))
  for (const i of students) {
    assert(assignment[i] === -1 || choices[i].includes(assignment[i]), 'unlisted offer')
    for (const p of choices[i]) {
      if (p === assignment[i]) break
      const order = orders[mode === 'common' ? 0 : p]
      assert.equal(rosters[p].length, seats[p], 'blocking vacancy')
      for (const j of rosters[p]) {
        if (tiers[p][i] === tiers[p][j]) {
          assert(order.indexOf(j) < order.indexOf(i), 'blocking lottery priority')
        } else {
          assert(tiers[p][j] < tiers[p][i], 'blocking tier priority')
        }
      }
    }
  }
  assert.deepEqual(assignment, match(profile, mode, orders), 'wrong stable assignment')
}

function permutations(values) {
  if (!values.length) return [[]]
  return values.flatMap((i) =>
    permutations(values.filter((j) => i !== j)).map((tail) => [i, ...tail]),
  )
}

export function enumerate(profile, mode) {
  const permutationsOfStudents = permutations(indices(profile.choices.length))
  const draws = mode === 'common' ? 1 : profile.seats.length
  const counts = new Map()
  const orders = []
  function visit() {
    if (orders.length === draws) {
      const key = match(profile, mode, orders).join(',')
      counts.set(key, (counts.get(key) ?? 0n) + 1n)
      return
    }
    for (const order of permutationsOfStudents) {
      orders.push(order)
      visit()
      orders.pop()
    }
  }
  visit()
  return counts
}

function integer(s) {
  assert.equal(typeof s, 'string')
  assert.match(s, /^(0|[1-9][0-9]*)$/)
  return BigInt(s)
}

function check(profile, mode, expected, report) {
  const total = [...expected.values()].reduce((a, b) => a + b)
  const rest = integer(report.unresolved)
  assert.equal(integer(report.total), total)
  assert.equal(report.exact, rest === 0n)
  const claimed = new Map()
  let mass = 0n
  for (const outcome of report.outcomes) {
    auditWitness(profile, mode, outcome)
    const key = outcome.assignment.join(',')
    assert(!claimed.has(key), 'duplicate assignment')
    const weight = integer(outcome.ways)
    assert(weight > 0n && weight <= (expected.get(key) ?? 0n), 'overcount')
    claimed.set(key, weight)
    mass += weight
  }
  assert.equal(mass + rest, total, 'missing mass')
  // The residual histogram is nonnegative in every cell, with total rest.
  // Thus the interval also covers every event made by pooling cells.
  for (const [key, truth] of expected) {
    const known = claimed.get(key) ?? 0n
    assert(known <= truth && truth <= known + rest, 'interval missed truth')
  }
}

function run() {
  const seed = 79531
  let state = seed
  const random = (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor((state / 4294967296) * n)
  }
  const stats = {
    seed,
    randomProfiles: 240,
    explicitProfiles: 3,
    histograms: 0,
    permutationsVisited: 0,
    witnesses: 0,
    budgetChecks: 0,
    partial: 0,
    damagedRejected: 0,
  }
  function compare(profile) {
    const tables = []
    for (const mode of ['common', 'separate']) {
      const expected = enumerate(profile, mode)
      tables.push(expected)
      for (const count of expected.values()) stats.permutationsVisited += Number(count)
      const report = solve(structuredClone(profile), mode)
      check(profile, mode, expected, report)
      assert(report.exact, JSON.stringify({ mode, profile }))
      stats.histograms++
      stats.witnesses += report.outcomes.length
      for (const limit of [1, 3]) {
        const limited = solve(structuredClone(profile), mode, limit)
        check(profile, mode, expected, limited)
        stats.budgetChecks++
        if (!limited.exact) stats.partial++
      }
    }
    return tables
  }
  // Student 2 loses the second seat to the loser of the first contest only
  // when last overall (common), or when beaten in a new two-way contest.
  const fork = {
    choices: [[0, 1], [0, 1], [1]],
    seats: [1, 1],
    tiers: [
      [0, 0, 0],
      [0, 0, 0],
    ],
  }
  const [shared, independent] = compare(fork)
  assert.deepEqual(
    shared,
    new Map([
      ['0,1,-1', 1n],
      ['1,0,-1', 1n],
      ['0,-1,1', 2n],
      ['-1,0,1', 2n],
    ]),
  )
  assert.deepEqual(independent, new Map([...shared.keys()].map((k) => [k, 9n])))
  const good = { assignment: [0, 1, -1], orders: [[0, 1, 2]] }
  auditWitness(fork, 'common', good)
  assert.throws(() => auditWitness(fork, 'common', { ...good, orders: [[2, 1, 0]] }), /blocking/)
  assert.throws(() => auditWitness(fork, 'common', { ...good, assignment: [0, 0, 1] }), /capacity/)
  const corrupt = structuredClone(solve(fork, 'common'))
  corrupt.outcomes[0].ways = '7'
  assert.throws(() => check(fork, 'common', shared, corrupt), /overcount/)
  stats.damagedRejected = 3

  compare({
    choices: [[], [1], [0, 1], [1]],
    seats: [0, 2],
    tiers: [
      [0, 1, 1, 0],
      [2, 1, 0, 1],
    ],
  })
  compare({
    choices: [
      [0, 1],
      [0, 1],
      [0, 1],
      [0, 1],
      [0, 1],
    ],
    seats: [2, 2],
    tiers: [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
  })

  for (let i = 0; i < stats.randomProfiles; i++) {
    const n = i < 8 ? 4 : 2 + random(3)
    const m = i < 8 ? 3 : n === 4 ? 2 : 2 + random(2)
    const programs = indices(m)
    const choices = indices(n).map(() => {
      const pool = programs.slice()
      const size = random(4) ? m : random(m + 1)
      return indices(size).map(() => pool.splice(random(pool.length), 1)[0])
    })
    const seats = programs.map(() => (random(2) ? 1 : random(n + 1)))
    const tiers = programs.map(() => {
      const groups = 1 + random(3)
      return indices(n).map(() => random(groups))
    })
    compare({ choices, seats, tiers })
  }
  assert(stats.partial > 0, 'no actual truncation occurred')
  console.log(JSON.stringify(stats))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) run()
