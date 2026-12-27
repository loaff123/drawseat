import { classes, maskOf, refine, family } from './symmetry.mjs'
function integers(a, k, top) {
  return (
    Array.isArray(a) &&
    a.length === k &&
    Array.from(a).every((x) => Number.isInteger(x) && x >= 0 && x <= top)
  )
}
function list(a, n) {
  return (
    Array.isArray(a) &&
    a.length <= n &&
    integers(a, a.length, n - 1) &&
    new Set(a).size === a.length
  )
}
function check(p, mode) {
  if (mode !== 'common' && mode !== 'separate') throw Error('Unknown lottery rule')
  if (!p || Object.keys(p).sort().join() !== 'choices,seats,tiers')
    throw Error('Use only choices, seats and tiers')
  const n = p.choices?.length,
    m = p.seats?.length
  if (!(n >= 2 && n <= 12 && m >= 1 && m <= 6 && integers(p.seats, m, 12)))
    throw Error('Use 2–12 applicants and 1–6 programs with 0–12 seats')
  if (!Array.isArray(p.choices) || !Array.from(p.choices).every((a) => list(a, m)))
    throw Error('Invalid choice list')
  if (
    !Array.isArray(p.tiers) ||
    p.tiers.length !== m ||
    !Array.from(p.tiers).every((t) => integers(t, n, 9))
  )
    throw Error('Invalid priority tiers')
}

// Sequential proposals provide an independently replayable trace.
export function replay(profile, mode, orders) {
  check(profile, mode)
  const { choices, seats, tiers } = profile,
    n = choices.length
  if (
    !Array.isArray(orders) ||
    orders.length !== (mode === 'common' ? 1 : seats.length) ||
    !Array.from(orders).every((a) => list(a, n) && a.length === n)
  )
    throw Error('Invalid draw')
  const queue = choices.map((_, i) => i)
  const next = choices.map(() => 0),
    held = seats.map(() => [])
  const steps = [],
    assignment = choices.map(() => -1)
  for (const applicant of queue) {
    const program = choices[applicant][next[applicant]++]
    if (program === undefined) continue
    const order = orders[mode === 'common' ? 0 : program],
      tier = tiers[program]
    const group = held[program]
    group.push(applicant)
    group.sort((i, j) => tier[i] - tier[j] || order.indexOf(i) - order.indexOf(j))
    assignment[applicant] = program
    const rejected = group.length > seats[program] ? group.pop() : -1
    if (rejected >= 0) {
      queue.push(rejected)
      assignment[rejected] = -1
    }
    steps.push({ applicant, program, rejected })
  }
  return { assignment, steps }
}

export function audit(profile, mode, { assignment, orders }) {
  const actual = replay(profile, mode, orders).assignment
  if (
    !Array.isArray(assignment) ||
    actual.length !== assignment.length ||
    actual.some((x, i) => x !== assignment[i])
  )
    throw Error('Assignment disagrees with draw')
  for (const [i, choices] of profile.choices.entries()) {
    for (const program of choices) {
      if (program === assignment[i]) break
      const tier = profile.tiers[program],
        order = orders[mode === 'common' ? 0 : program]
      let ahead = 0
      for (const [j, a] of assignment.entries())
        if (
          a === program &&
          (tier[j] < tier[i] || (tier[j] === tier[i] && order.indexOf(j) < order.indexOf(i)))
        )
          ahead++
      if (ahead < profile.seats[program]) throw Error('Blocking pair')
    }
  }
  return true
}

const size = new Uint8Array(1 << 12)
for (let i = 1; i < size.length; i++) size[i] = size[i >> 1] + (i & 1)
const bitIndex = (bit) => 31 - Math.clz32(bit)
const factorial = [1]
for (let i = 1; i <= 12; i++) factorial.push(i * factorial.at(-1))

// Each entry is the transitive set of earlier applicants in one lottery.
// Insert every winner before every loser within a contested priority tier.
function condition(pred, winners, losers) {
  let earlier = winners
  for (let w = winners; w; w &= w - 1) earlier |= pred[bitIndex(w & -w)]
  if (earlier & losers) return null
  return pred.map((p, i) => ((p | (1 << i)) & losers ? p | earlier : p))
}

function witness(pred) {
  let placed = 0
  return pred.map(() => {
    const i = pred.findIndex((bits, i) => !(placed & (1 << i)) && !(bits & ~placed))
    if (i < 0) throw Error('Cyclic priority constraints')
    placed |= 1 << i
    return i
  })
}

// Free applicants can be inserted in n!/k! ways after ordering the k involved.
function counter(n) {
  const memo = new Map(),
    dp = new Uint32Array(1 << n)
  return (pred) => {
    const key = String.fromCharCode(...pred)
    if (memo.has(key)) return memo.get(key)
    let involved = 0
    pred.forEach((bits, i) => {
      if (bits) involved |= bits | (1 << i)
    })
    dp.fill(0, 0, involved + 1)
    function count(left) {
      if (!left) return 1
      if (dp[left]) return dp[left]
      let sum = 0
      for (let m = left; m; m &= m - 1) {
        const bit = m & -m
        if (!(pred[bitIndex(bit)] & left)) sum += count(left ^ bit)
      }
      return (dp[left] = sum)
    }
    const result = BigInt(count(involved) * (factorial[n] / factorial[size[involved]]))
    if (memo.size < 50000) memo.set(key, result)
    return result
  }
}
// Every call covers a disjoint set of complete lottery orders. Batch proposals
// and branch only when a seat boundary splits a priority tier.
export function solve(profile, mode, limit = 10000, grouped = false) {
  check(profile, mode)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50000)
    throw Error('Use a budget of 1–50000 nodes')
  const { choices, seats, tiers } = profile,
    n = choices.length,
    m = seats.length
  const groups = tiers.map((row) => {
    const masks = Array(10).fill(0)
    row.forEach((t, i) => {
      masks[t] |= 1 << i
    })
    return masks.filter(Boolean)
  })
  if (typeof grouped !== 'boolean') throw Error('Invalid grouping')
  const types = grouped ? classes(profile) : null
  const k = mode === 'common' ? 1 : m,
    full = (1 << n) - 1
  const total = BigInt(factorial[n]) ** BigInt(k),
    freq = new Map(),
    count = counter(n)
  let resolved = 0n,
    nodes = 0,
    leaves = 0
  function visit(held, free, next, relations, cells, mult) {
    if (nodes >= limit) return
    nodes++
    while (free) {
      for (let r = free; r; r &= r - 1) {
        const i = bitIndex(r & -r)
        if (next[i] < choices[i].length) held[choices[i][next[i]++]] |= 1 << i
      }
      free = 0
      for (let a = 0; a < m; a++) {
        const offered = held[a]
        if (size[offered] <= seats[a]) continue
        let left = seats[a],
          included = 0
        for (const mask of groups[a]) {
          const tie = mask & offered
          if (!left) break
          if (size[tie] <= left) {
            included |= tie
            left -= size[tie]
            continue
          }
          const index = mode === 'common' ? 0 : a
          for (let win = tie; win && nodes < limit; win = (win - 1) & tie) {
            if (size[win] !== left) continue
            const branch = grouped ? refine(cells, win, tie, size) : null
            if (grouped && !branch) continue
            const pred = condition(relations[index], win, tie ^ win)
            if (!pred) continue
            const newHeld = held.slice(),
              newOrder = relations.slice()
            newHeld[a] = included | win
            newOrder[index] = pred
            visit(
              newHeld,
              free | (offered ^ newHeld[a]),
              next.slice(),
              newOrder,
              branch?.cells,
              mult * (branch?.factor ?? 1n),
            )
          }
          return
        }
        held[a] = included
        free |= offered ^ included
      }
    }
    const assignment = choices.map((_, i) => held.findIndex((mask) => mask & (1 << i)))
    const orbit = grouped ? family(types, assignment) : null
    const tag = orbit?.key ?? assignment.join()
    const ways = mult * relations.reduce((x, p) => x * count(p), 1n)
    if (!freq.has(tag)) {
      const entry = { assignment, ways: 0n, orders: relations.map(witness) }
      if (grouped) entry.copies = orbit.copies
      audit(profile, mode, entry)
      freq.set(tag, entry)
    }
    freq.get(tag).ways += ways
    resolved += ways
    leaves++
  }
  visit(
    seats.map(() => 0),
    full,
    choices.map(() => 0),
    Array(k).fill(choices.map(() => 0)),
    types?.map(maskOf),
    1n,
  )
  if (resolved > total) throw Error('Overlap in partition')
  const outcomes = [...freq.values()]
    .sort((a, b) => (a.ways === b.ways ? 0 : a.ways > b.ways ? -1 : 1))
    .map((o) => ({ ...o, ways: String(o.ways) }))
  if (grouped && outcomes.some((o) => BigInt(o.ways) % BigInt(o.copies)))
    throw Error('Uneven orbit')
  return {
    ...(grouped ? { groups: types } : {}),
    profile: structuredClone(profile),
    mode,
    limit,
    exact: resolved === total,
    total: String(total),
    unresolved: String(total - resolved),
    nodes,
    leaves,
    outcomes,
  }
}

export function event(report, accept) {
  if (report.groups) throw Error('Use marginal or together with grouped results')
  const lower = report.outcomes.reduce(
    (w, o) => (accept(o.assignment) ? w + BigInt(o.ways) : w),
    0n,
  )
  return {
    lower: String(lower),
    upper: String(lower + BigInt(report.unresolved)),
    total: report.total,
  }
}
