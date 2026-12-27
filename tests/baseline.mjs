// Reference for six applicants. Enumerate all full orders once at each
// program and combine equal priority lists with multiplicity. The first
// capacity-many listers can never be displaced, so permute them freely.
import { match } from './oracle.mjs'
export function reduced(profile) {
  const n = profile.choices.length
  if (n > 6) throw Error('Only for small reference inputs')
  const all = [],
    prefix = []
  function generate(mask) {
    if (prefix.length === n) all.push([...prefix])
    for (let i = 0; i < n; i++)
      if (!(mask & (1 << i))) {
        prefix.push(i)
        generate(mask | (1 << i))
        prefix.pop()
      }
  }
  generate(0)
  const tables = profile.seats.map((cap, j) => {
    const groups = new Map()
    for (const order of all) {
      const tier = profile.tiers[j]
      const ranked = order
        .filter((i) => profile.choices[i].includes(j))
        .sort((a, b) => tier[a] - tier[b])
      const signature =
        cap === 0 ? '' : ranked.slice(0, cap).sort().join() + ':' + ranked.slice(cap).join()
      if (!groups.has(signature)) groups.set(signature, { order, weight: 0n })
      groups.get(signature).weight++
    }
    return [...groups.values()]
  })
  const counts = new Map(),
    orders = []
  const classes = tables.map((t) => t.length)
  if (classes.reduce((a, b) => a * b, 1) > 1000000) throw Error('Reference too large')
  function visit(weight) {
    if (orders.length === tables.length) {
      const key = match(profile, 'separate', orders).join()
      counts.set(key, (counts.get(key) ?? 0n) + weight)
      return
    }
    for (const { order, weight: w } of tables[orders.length]) {
      orders.push(order)
      visit(weight * w)
      orders.pop()
    }
  }
  visit(1n)
  return { counts, classes }
}
