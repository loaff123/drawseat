import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { solve, event, audit } from './engine.mjs'
import { examples } from './examples.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const same = (a) => a[0] >= 0 && a[0] === a[1]
try {
  const args = process.argv.slice(2)
  if (!args.length) {
    for (const mode of ['common', 'separate']) {
      const r = solve(examples[0].profile, mode)
      const p = event(r, same)
      console.log(
        mode +
          ' | ' +
          r.outcomes.length +
          ' assignments | ' +
          r.leaves +
          ' leaves | same program for 1 and 2: ' +
          p.lower +
          '/' +
          p.total +
          ' (' +
          ((100 * Number(p.lower)) / Number(p.total)).toFixed(4) +
          '%)',
      )
    }
  } else if (args[0] === '--verify' && args.length === 2) {
    const r = read(args[1])
    for (const o of r.outcomes) audit(r.profile, r.mode, o)
    if (!isDeepStrictEqual(r, solve(r.profile, r.mode, r.limit, r.groups !== undefined)))
      throw Error('Counts or witnesses differ from deterministic replay')
    console.log(
      'Verified counts, stability and all representative orders. ' +
        (r.exact ? 'Complete.' : 'Partial.'),
    )
  } else if (args[0] === '--json' && args.length >= 2 && args.length <= 4) {
    const p = args[2] ? read(args[2]) : examples[0].profile
    const r = solve(
      p,
      args[1],
      args[3] === undefined ? undefined : Number(args[3]),
      p.choices.length >= 9,
    )
    console.log(JSON.stringify(r))
  } else
    throw Error(
      'Usage: node cli.mjs [--json common|separate [profile.json [nodes]] | --verify report.json]',
    )
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
