import { marginal, together, pairExample } from './symmetry.mjs'
import { solve, replay } from './engine.mjs'
import { examples } from './examples.mjs'

const $ = (id) => document.getElementById(id)
const text = (id, value) => ($(id).textContent = value)
const staticText = Array.from(document.querySelectorAll('[data-z]'), (el) => [el, el.textContent])
let chinese = false
const tr = (en, zh) => (chinese ? zh : en)
const modes = ['common', 'separate']
const label = (m) =>
  m === 'common' ? tr('Shared draw', '统一抽签') : tr('Separate draws', '独立抽签')
const school = (index) => (index < 0 ? tr('No offer', '未录取') : 'ABCDEF'[index])
const schoolLetter = (a) => (a < 0 ? '–' : school(a))
const tag = (index) => '#' + (index + 1)
const node = (name, content, style) => {
  const el = document.createElement(name)
  if (content !== undefined) el.textContent = content
  if (style) el.className = style
  return el
}
function options(id, items, selected) {
  $(id).replaceChildren(...items.map(([key, value]) => new Option(value, key)))
  $(id).value = selected
}
let profile,
  reports,
  example = 0,
  student = 0,
  partner = 1,
  steps = []

// Percentages are for display only. Interval limits are rounded outward.
function tenth(n) {
  return (Number(n) / 10).toFixed(1) + '%'
}
function format({ lower, upper, total }) {
  const l = BigInt(lower) * 1000n,
    u = BigInt(upper) * 1000n,
    d = BigInt(total)
  if (l !== u) return tenth(l / d) + '–' + tenth((u + d - 1n) / d)
  const rounded = (2n * l + d) / (2n * d)
  if (rounded === 0n && l) return '<0.1%'
  if (rounded === 1000n && l < 1000n * d) return '>99.9%'
  return tenth(rounded)
}
function fraction({ lower, upper, total }) {
  return (lower === upper ? lower : '[' + lower + ', ' + upper + ']') + ' / ' + total
}
function independent(report) {
  let product = 0n
  for (let j = 0; j < profile.seats.length; j++) {
    product +=
      BigInt(marginal(report, student, j).lower) * BigInt(marginal(report, partner, j).lower)
  }
  return format({ lower: product, upper: product, total: BigInt(report.total) ** 2n })
}
function lang() {
  document.documentElement.lang = chinese ? 'zh-Hans' : 'en'
  document.title = 'DrawSeat · ' + tr('School choice lab', '入学分配实验室')
  for (const [el, en] of staticText) el.textContent = tr(en, el.dataset.z)
  text('lang', tr('中文', 'EN'))
  $('lang').lang = tr('zh-Hans', 'en')
  for (const [key, en, zh] of [
    ['example', 'Case', '样例'],
    ['student', 'Applicant', '申请人'],
    ['partner', 'Second applicant', '第二位申请人'],
    ['mode', 'Rule for replay and export', '回放与导出规则'],
    ['scenario', 'Final assignment', '最终分配'],
    ['prev', 'Previous proposal', '上一次申请'],
    ['next', 'Next proposal', '下一次申请'],
    ['step', 'Proposal step', '申请步骤'],
  ])
    $(key).setAttribute('aria-label', tr(en, zh))
}
function roster() {
  const { seats, choices, tiers } = profile
  const cases = examples.map((c, i) => [i, tr(c.en, c.zh)])
  if (example === -1) cases.push([-1, tr('Custom case', '自定义样例')])
  options('example', cases, example)
  const total = seats.reduce((a, b) => a + b, 0)
  text(
    'scope',
    tr(
      choices.length + ' applicants · ' + total + ' seats',
      choices.length + ' 位申请人 · ' + total + ' 个名额',
    ),
  )
  text('size', tr(seats.length + ' programs', seats.length + ' 个项目'))
  $('places').replaceChildren(
    ...seats.map((n, j) => {
      const el = node('span')
      el.append(node('b', school(j)), n + tr(n === 1 ? ' seat' : ' seats', ' 席'))
      return el
    }),
  )
  $('people').replaceChildren(
    ...choices.map((list, i) => {
      const button = node('button', undefined, 'person')
      const picks = node('span', undefined, 'picks')
      for (const j of list) {
        const pref = node('span', school(j))
        const priority = node('small', tiers[j][i])
        pref.append(priority)
        picks.append(pref)
      }
      if (!list.length) picks.append('—')
      const description = list
        .map((j) => school(j) + tr(' priority ', ' 优先级 ') + tiers[j][i])
        .join(', ')
      button.setAttribute('aria-label', tag(i) + ' ' + (description || tr('No choices', '无志愿')))
      button.append(node('b', tag(i)), picks)
      button.onclick = () => {
        choose(i)
        if (matchMedia('(max-width:760px)').matches) $('student').focus()
      }
      return button
    }),
  )
  options(
    'student',
    choices.map((_, i) => [i, tr('Applicant ', '申请人 ') + tag(i)]),
    student,
  )
  choose(student)
}
function choose(i) {
  if (i === partner) partner = student
  student = i
  $('student').value = i
  const entries = profile.choices.map((_, k) => [k, tag(k)]).filter(([k]) => k !== i)
  options('partner', entries, partner)
  Array.from($('people').children).forEach((el, k) => el.setAttribute('aria-pressed', i === k))
  chart()
}
function chart() {
  if (special) rule()
  const programs = [...profile.seats.keys(), -1]
  const exact = modes.every((m) => reports[m].exact)
  const numbers = {}
  $('histogram').replaceChildren(
    ...programs.map((j) => {
      const bin = node('div', undefined, 'bin' + (exact ? '' : ' partial'))
      bin.append(node('strong', school(j)))
      numbers[j] = {}
      for (const m of modes) {
        const stat = marginal(reports[m], student, j)
        numbers[j][m] = stat
        const bar = node('div', undefined, 'track ' + m)
        const start = (100 * Number(stat.lower)) / Number(stat.total)
        const delta = (100 * Number(BigInt(stat.upper) - BigInt(stat.lower))) / Number(stat.total)
        const fill = node('span', undefined, 'fill')
        fill.style.width = start + '%'
        const extra = node('span', undefined, 'uncertain')
        extra.style.left = start + '%'
        extra.style.width = delta + '%'
        bar.append(fill, extra)
        const value = node('div', undefined, 'value ' + m)
        value.append(node('span', label(m) + ' ', 'sr'), format(stat))
        value.title = fraction(stat)
        bin.append(bar, value)
      }
      return bin
    }),
  )
  $('status').replaceChildren(
    ...modes.map((m) => {
      const report = reports[m]
      const message = report.exact
        ? tr('exact counts', '完整计数')
        : tr('bounded · unresolved ', '区间 · 未决 ') +
          format({ lower: report.unresolved, upper: report.unresolved, total: report.total })
      return node('span', label(m) + ' · ' + message)
    }),
  )
  if (!exact)
    $('status').append(
      node(
        'div',
        tr(
          'Stripes show possible extra probability. Search stopped at the work limit.',
          '条纹表示额外的可能范围，搜索已达计算上限。',
        ),
      ),
    )
  text(
    'pairtitle',
    tr('Same program · ' + tag(student) + ' and', '同一项目 · ' + tag(student) + ' 与'),
  )
  const pair = {}
  $('together').replaceChildren(
    ...modes.map((m) => {
      const cell = node('div', undefined, m)
      const stat = together(reports[m], student, partner)
      pair[m] = stat
      cell.append(node('span', label(m)), node('b', format(stat), reports[m].exact ? '' : 'range'))
      cell.title = fraction(stat)
      const jump = node(
        'button',
        BigInt(stat.lower)
          ? tr('Replay together ↓', '回放同项目结果 ↓')
          : tr('No shared offer found', '未找到同项目结果'),
        'outline',
      )
      jump.disabled = !BigInt(stat.lower)
      jump.setAttribute('aria-label', label(m) + ' · ' + jump.textContent)
      jump.onclick = () => {
        const witness = pairExample(reports[m], student, partner)
        $('mode').value = m
        rule(-1, 1, witness)
        $('scenario').focus()
        document.querySelector('.replay').scrollIntoView()
      }
      cell.append(jump)
      return cell
    }),
  )
  let note = tr('Both must receive an offer from the same program.', '两人都须录取到同一项目。')
  if (exact)
    note +=
      tr(' Assuming independent offers would give ', ' 假设两人录取相互独立，分别会得到 ') +
      independent(reports.common) +
      tr(' and ', ' 和 ') +
      independent(reports.separate) +
      tr('.', '。')
  text('pairnote', note)
  $('raw').replaceChildren()
  for (const m of modes) {
    const r = reports[m]
    $('raw').append(
      node('h3', label(m)),
      node('p', tr('Unresolved ', '未决 ') + r.unresolved + ' / ' + r.total),
    )
    $('raw').append(node('p', tr('Nodes used ', '搜索节点 ') + r.nodes + ' / ' + r.limit))
    for (const j of programs)
      $('raw').append(node('p', school(j) + ' · ' + fraction(numbers[j][m])))
    $('raw').append(node('p', tr('Together', '同一项目') + ' · ' + fraction(pair[m])))
  }
}
let special = null
function scenario(index = 0, step = 1) {
  const r = reports[$('mode').value]
  $('empty').hidden = !!r.outcomes.length
  $('walk').hidden = !r.outcomes.length
  if (!r.outcomes.length) return
  const { assignment, orders, ways, copies = 1 } = index === -1 ? special : r.outcomes[index]
  const stat = { lower: ways, upper: String(BigInt(ways) + BigInt(r.unresolved)), total: r.total }
  text(
    'mass',
    (copies > 1
      ? tr('Group of ' + copies + ' assignments · ', '共 ' + copies + ' 种分配，整组概率 ')
      : tr('Assignment probability ', '该分配概率 ')) + format(stat),
  )
  $('mass').title = fraction(stat)
  if (index === -1) {
    const p = together(r, student, partner)
    text(
      'mass',
      tag(student) +
        ' + ' +
        tag(partner) +
        tr(' together across all outcomes · ', ' 在全部结果中同项目的概率 · ') +
        format(p),
    )
    $('mass').title = fraction(p)
  }
  $('final').replaceChildren(
    ...assignment.map((j, i) => {
      const pick = node('span', tag(i) + ' → ')
      pick.append(node('b', school(j)))
      return pick
    }),
  )
  $('orders').replaceChildren(
    ...orders.map((order, j) => {
      const line = node('p')
      line.append(
        node('strong', r.mode === 'common' ? tr('All', '全部') : school(j)),
        order.map(tag).join(' · '),
      )
      return line
    }),
  )
  steps = replay(profile, r.mode, orders).steps
  $('step').max = steps.length
  advance(Math.min(step, steps.length))
}
function rule(index = 0, step = 1, witness = null) {
  special = witness
  const { outcomes } = reports[$('mode').value]
  options(
    'scenario',
    outcomes.map((o, i) => [
      i,
      tr('Outcome ', '结果 ') + (i + 1) + ' · ' + o.assignment.map(schoolLetter).join(''),
    ]),
    index,
  )
  if (special) {
    $('scenario').prepend(
      new Option(
        tr('Pair example', '配对示例') + ' · ' + special.assignment.map(schoolLetter).join(''),
        -1,
      ),
    )
    $('scenario').value = index
  }
  scenario(index, step)
}
function advance(n) {
  n = Math.max(0, Math.min(n, steps.length))
  $('step').value = n
  text('number', n + ' / ' + steps.length)
  $('prev').disabled = !n
  $('next').disabled = n === steps.length
  $('step').disabled = !steps.length
  const held = profile.seats.map(() => new Set())
  for (const { applicant, program, rejected } of steps.slice(0, n)) {
    held[program].add(applicant)
    held[program].delete(rejected)
  }
  $('held').replaceChildren(
    ...held.map((set, j) =>
      node('span', school(j) + ' · ' + ([...set].map(tag).join(', ') || '—')),
    ),
  )
  let message = steps.length
    ? tr('All seats start empty.', '开始时全部空缺。')
    : tr('No applications.', '无人申请。')
  if (n) {
    const { applicant, program, rejected } = steps[n - 1]
    message =
      tag(applicant) +
      ' → ' +
      school(program) +
      ' · ' +
      (rejected < 0 ? tr('Held', '暂留') : tag(rejected) + tr(' rejected', ' 被拒'))
    if (n === steps.length) message += tr(' · Final', ' · 最终结果')
  }
  text('event', message)
}
function load(input, id, limit = 10000) {
  const next = {
    common: solve(input, 'common', limit, input.choices?.length >= 9),
    separate: solve(input, 'separate', limit, input.choices?.length >= 9),
  }
  special = null
  profile = input
  reports = next
  example = id
  student = 0
  partner = 1
  $('mode').value = 'common'
  $('counts').open = false
  text('notice', '')
  roster()
  rule()
}
$('lang').onclick = () => {
  chinese = !chinese
  text('notice', '')
  const state = [+$('scenario').value, +$('step').value, special]
  special = null
  lang()
  roster()
  rule(...state)
}
$('guide').onclick = () => $('method').showModal()
$('example').onchange = () => {
  const i = +$('example').value
  if (i >= 0) load(examples[i].profile, i)
}
$('student').onchange = () => choose(+$('student').value)
$('partner').onchange = () => {
  partner = +$('partner').value
  chart()
}
$('mode').onchange = () => rule()
$('scenario').onchange = () => scenario(+$('scenario').value)
$('step').oninput = () => advance(+$('step').value)
$('prev').onclick = () => advance(+$('step').value - 1)
$('next').onclick = () => advance(+$('step').value + 1)

$('edit').onclick = () => {
  $('limit').value = reports.common.limit
  $('choices').value = profile.choices.map((list) => list.map(school).join('') || '-').join('\n')
  $('seats').value = profile.seats.join(' ')
  $('tiers').value = profile.tiers.map((t) => t.join('')).join('\n')
  text('error', '')
  $('editor').showModal()
}
$('cancel').onclick = () => $('editor').close()
$('form').onsubmit = (e) => {
  e.preventDefault()
  const rows = (id) =>
    $(id)
      .value.trim()
      .split('\n')
      .map((s) => s.replace(/\s+/g, ''))
  const seats = $('seats').value.trim().split(/\s+/)
  if (seats.length > 6 || seats.some((s) => !/^([0-9]|1[0-2])$/.test(s)))
    return text(
      'error',
      tr('Enter 1–6 seat counts between 0 and 12.', '请输入 1 至 6 个名额数，每项 0 至 12。'),
    )
  const lists = rows('choices').map((s) => s.toUpperCase())
  if (
    lists.length < 2 ||
    lists.length > 12 ||
    lists.some(
      (s) =>
        s !== '-' &&
        (!s ||
          [...s].some((ch) => !'ABCDEF'.slice(0, seats.length).includes(ch)) ||
          new Set(s).size !== s.length),
    )
  )
    return text(
      'error',
      tr(
        'Check 2–12 lists. Use each available letter once at most or - for no choices.',
        '请检查 2 至 12 行志愿。各项目字母每行至多一次，无志愿填 -。',
      ),
    )
  const choices = lists.map((s) => (s === '-' ? [] : [...s].map((ch) => 'ABCDEF'.indexOf(ch))))
  const lines = $('tiers').value.trim()
    ? rows('tiers')
    : seats.map(() => '0'.repeat(choices.length))
  if (
    lines.length !== seats.length ||
    lines.some((s) => !/^\d+$/.test(s) || s.length !== choices.length)
  )
    return text(
      'error',
      tr(
        'Each program needs one row with a digit for every applicant.',
        '每个项目一行，每位申请人填写一位数字。',
      ),
    )
  load(
    { seats: seats.map(Number), choices, tiers: lines.map((s) => [...s].map(Number)) },
    -1,
    +$('limit').value,
  )
  $('editor').close()
}
$('download').onclick = () => {
  const link = node('a')
  const m = $('mode').value
  link.download = 'drawseat-' + m + '.json'
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(reports[m]) + '\n'], { type: 'application/json' }),
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
$('upload').onclick = () => $('file').click()
$('file').onchange = async () => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  if (file.size > 10000000)
    return text('notice', tr('Use JSON up to 10 MB.', 'JSON 文件上限为 10 MB。'))
  try {
    const input = JSON.parse(await file.text())
    if (input?.profile && input.limit > 10000)
      return text(
        'notice',
        tr(
          'Web limit is 10,000 nodes. Use CLI --verify or import only the profile.',
          '网页上限为 10,000 个节点。请使用命令行 --verify，或仅导入配置。',
        ),
      )
    const cap =
      input?.profile && Number.isInteger(input.limit) && input.limit > 0 && input.limit <= 10000
        ? input.limit
        : 10000
    load(input?.profile ?? input, -1, cap)
    text(
      'notice',
      tr('Recomputed both draws from the imported case.', '已根据导入的样例重算两种抽签规则。'),
    )
  } catch {
    text(
      'notice',
      tr(
        'Cannot read case. Use a profile JSON or an exported report.',
        '无法读取样例，请导入有效的配置 JSON 或导出报告。',
      ),
    )
  }
}
lang()
load(examples[0].profile, 0)
