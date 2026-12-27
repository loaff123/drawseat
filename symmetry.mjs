const fact = [1]
for (let i = 1; i <= 12; i++) fact.push(i * fact[i - 1])

export function classes({ choices, tiers }) {
  const byProfile = new Map()
  choices.forEach((list, i) => {
    const key = list.join() + ':' + tiers.map((row) => row[i]).join()
    if (!byProfile.has(key)) byProfile.set(key, [])
    byProfile.get(key).push(i)
  })
  return [...byProfile.values()]
}

export function maskOf(group) {
  return group.reduce((m, i) => m | (1 << i), 0)
}

// A cell has shared the full contest history. Keep just the lexicographically
// last winning subset of each size and multiply by its number of relabellings.
export function refine(cells, win, tie, size) {
  const next = []
  let factor = 1
  for (const mask of cells) {
    const yes = mask & win,
      no = mask & ~win
    if (mask & tie && (mask & tie) !== mask) throw Error('Cell straddles contest')
    if (yes && no) {
      if ((yes & -yes) < 1 << (31 - Math.clz32(no))) return null
      factor *= fact[size[mask]] / (fact[size[yes]] * fact[size[no]])
      next.push(yes, no)
    } else next.push(mask)
  }
  return { cells: next, factor: BigInt(factor) }
}

export function family(groups, a) {
  let copies = 1
  const key = groups
    .map((g) => {
      const values = g.map((i) => a[i]).sort((x, y) => x - y)
      const counts = new Map()
      for (const x of values) counts.set(x, (counts.get(x) || 0) + 1)
      let divisor = 1
      for (const n of counts.values()) divisor *= fact[n]
      copies *= fact[g.length] / divisor
      return values.join()
    })
    .join(':')
  return { key, copies }
}

// All assignments in a family have equal observed mass, even if the
// traversal is partial. Shared-type pairs sample without replacement.
function sum(report, weight) {
  let lower = 0n
  for (const o of report.outcomes) {
    const [a, b] = weight(o.assignment)
    const numerator = BigInt(o.ways) * BigInt(a)
    if (numerator % BigInt(b)) throw Error('Fractional order count')
    lower += numerator / BigInt(b)
  }
  return {
    lower: String(lower),
    upper: String(lower + BigInt(report.unresolved)),
    total: report.total,
  }
}
function groupOf(report, i) {
  if (!Number.isInteger(i) || i < 0 || i >= report.profile.choices.length)
    throw Error('Unknown applicant')
  return report.groups?.find((g) => g.includes(i)) ?? [i]
}
export function marginal(report, i, j) {
  const g = groupOf(report, i)
  if (!Number.isInteger(j) || j < -1 || j >= report.profile.seats.length)
    throw Error('Unknown program')
  return sum(report, (a) => [g.filter((x) => a[x] === j).length, g.length])
}
export function together(report, i, k) {
  if (i === k) throw Error('Select two distinct applicants')
  const g = groupOf(report, i),
    h = groupOf(report, k)
  return sum(report, (a) => {
    let matches = 0
    for (const x of g) if (a[x] >= 0) for (const y of h) if (x !== y && a[x] === a[y]) matches++
    return [matches, g.length * (h.length - Number(g === h))]
  })
}

// Find one resolved witness where the selected pair receives the same offer.
// Within a family, permute names in the assignment and every order together.
export function pairExample(report, i, k) {
  if (i === k) throw Error('Select two distinct applicants')
  const g = groupOf(report, i),
    h = groupOf(report, k)
  for (const o of report.outcomes) {
    for (const x of g)
      for (const y of h) {
        if (x === y || o.assignment[x] < 0 || o.assignment[x] !== o.assignment[y]) continue
        const names = o.assignment.map((_, a) => a)
        function swapTo(pos, target) {
          const current = names.indexOf(target)
          ;[names[pos], names[current]] = [names[current], names[pos]]
        }
        swapTo(x, i)
        swapTo(y, k)
        const assignment = []
        names.forEach((name, pos) => (assignment[name] = o.assignment[pos]))
        return { ...o, assignment, orders: o.orders.map((order) => order.map((a) => names[a])) }
      }
  }
  return null
}
