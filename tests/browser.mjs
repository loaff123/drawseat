import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { replay } from '../engine.mjs'
import { examples } from '../examples.mjs'
const path = process.env.CAPTURE
mkdirSync(path, { recursive: true })
const root = process.env.STATIC_ROOT
const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript' }
const files = ['index.html', 'app.mjs', 'style.css', 'engine.mjs', 'examples.mjs', 'symmetry.mjs']
const server = createServer((req, res) => {
  const name = req.url === '/drawseat/' ? 'index.html' : req.url.slice('/drawseat/'.length)
  if (!req.url.startsWith('/drawseat/') || !files.includes(name)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': types[name.split('.').at(-1)] + '; charset=utf-8' })
  res.end(readFileSync(root + '/' + name))
})
if (!process.argv[2]) await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = process.argv[2] ?? 'http://127.0.0.1:' + server.address().port + '/drawseat/'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
console.log('Chromium', browser.version(), url)
try {
  for (const width of [1280, 390, 320]) {
    const mobile = width < 500
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.setDefaultTimeout(6000)
    const errors = [],
      seen = new Set()
    page.on('requestfailed', (r) => errors.push(r.url()))
    page.on('response', (r) => {
      if (r.status() >= 400 || !r.url().startsWith(url)) errors.push(r.url())
      seen.add(r.url().slice(url.length) || 'index.html')
    })
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    const el = (s) => page.locator(s)
    const txt = (s) => el(s).innerText()
    const hit = (s) => (mobile ? el(s).tap() : el(s).click())
    const snap = async (name) => {
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow ' + width + ' ' + name,
      )
      await page.screenshot({ path: path + '/' + width + '-' + name + '.png', fullPage: true })
    }
    const axe = async () => {
      const violations = await page.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [
          v.id,
          v.impact,
          v.nodes.map((n) => n.target),
        ]),
      )
      if (violations.length) console.log(width, JSON.stringify(violations))
      assert.deepEqual(
        violations.filter((v) => ['serious', 'critical'].includes(v[1])),
        [],
      )
    }
    const save = async (name) => {
      const [d] = await Promise.all([page.waitForEvent('download'), hit('#download')])
      const f = path + '/' + width + '-' + name + '.json'
      await d.saveAs(f)
      return JSON.parse(readFileSync(f))
    }
    await page.goto(url)
    await el('#people button').first().waitFor()
    assert.deepEqual([...seen].sort(), [...files].sort())
    await page.reload()
    await el('#people button').first().waitFor()
    assert.deepEqual(await el('#together b').allTextContents(), ['33.3%', '28.6%'])
    assert.equal(await el('html').getAttribute('lang'), 'en')
    await snap('demo')
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })
    await axe()
    await page.keyboard.press('Tab')
    assert(await el('#guide').evaluate((e) => e === document.activeElement))
    await page.keyboard.press('Enter')
    await el('#method').waitFor()
    await page.keyboard.press('Escape')
    await hit('#people button:nth-child(2)')
    assert.equal(await el('#student').inputValue(), '1')
    assert.equal(await el('#partner').inputValue(), '0')
    await el('#partner').selectOption('3')
    await hit('#counts summary')
    assert.match(await txt('#raw'), /373248000/)
    for (const mode of ['common', 'separate']) {
      await el('#mode').selectOption(mode)
      const r = await save(mode)
      assert.equal(r.mode, mode)
      assert.equal(r.outcomes.length, mode === 'common' ? 16 : 63)
      assert.equal(await el('#scenario option').count(), r.outcomes.length)
      for (const i of width === 1280 ? r.outcomes.keys() : [0, r.outcomes.length - 1]) {
        await el('#scenario').selectOption(String(i))
        const o = r.outcomes[i]
        const steps = replay(r.profile, r.mode, o.orders).steps
        await el('#step').press('End')
        assert.equal(await el('#step').inputValue(), String(steps.length))
        assert.match(await txt('#event'), /Final/)
        const bySchool = await el('#held span').allTextContents()
        for (const [j, s] of bySchool.entries()) {
          const list = Array.from(s.matchAll(/#(\d+)/g), (m) => +m[1] - 1).sort()
          assert.deepEqual(list, o.assignment.flatMap((v, k) => (v === j ? [k] : [])).sort())
        }
      }
      await hit('#prev')
      await hit('#next')
    }
    await hit('#edit')
    await el('#choices').fill('AA\nB')
    await hit('#apply')
    assert.match(await txt('#error'), /Check/)
    await hit('#cancel')
    for (const cap of ['5', '1']) {
      await hit('#edit')
      await el('#limit').fill(cap)
      await hit('#apply')
      assert.match(await txt('#status'), /unresolved/)
      const r = await save('budget' + cap)
      assert(!r.exact)
      if (cap === '1') assert(await el('#empty').isVisible())
      else await snap('bounds')
    }
    for (const [input, msg] of [
      [{ seats: [] }, 'Cannot'],
      [{ profile: examples[0].profile, limit: 12000 }, '10,000'],
    ]) {
      await el('#file').setInputFiles({
        name: 'bad.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(input)),
      })
      await page.waitForFunction(
        (m) => document.querySelector('#notice').textContent.includes(m),
        msg,
      )
    }
    await el('#file').setInputFiles(path + '/' + width + '-separate.json')
    await page.waitForFunction(() =>
      document.querySelector('#notice').textContent.includes('Recomputed'),
    )
    assert.deepEqual(await el('#together b').allTextContents(), ['33.3%', '28.6%'])
    await el('#example').selectOption('3')
    assert.match(await txt('#mass'), /7484400/)
    assert.deepEqual(await el('#together b').allTextContents(), ['9.1%', '9.1%'])
    const group = await save('group')
    assert.deepEqual(group.profile, examples[3].profile)
    await el('#partner').selectOption('2')
    await hit('#together .separate button')
    assert.equal(await el('#mode').inputValue(), 'separate')
    assert.equal(await txt('#final span:nth-child(1) b'), await txt('#final span:nth-child(3) b'))
    assert.equal(await el('#scenario').inputValue(), '-1')
    await el('#step').press('End')
    await hit('#lang')
    assert.equal(await el('html').getAttribute('lang'), 'zh-Hans')
    assert.equal(await el('#scenario').inputValue(), '-1')
    assert.match(await txt('#event'), /最终/)
    assert.match(await txt('#mass'), /9.1%/)
    await snap('zh')
    await axe()
    await el('#scenario').selectOption('0')
    assert.match(await txt('#mass'), /整组/)
    await hit('#edit')
    await el('#choices').fill('-\n-')
    await el('#tiers').fill('')
    await el('#seats').fill('0')
    await hit('#apply')
    assert.match(await txt('#event'), /无人/)
    assert.deepEqual(errors, [])
    console.log(width, 'passed', seen.size, 'resources, no console or request failures')
    await page.close()
  }
} finally {
  await browser.close()
  server.close()
}
