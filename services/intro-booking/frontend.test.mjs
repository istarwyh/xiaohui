import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

const source = readFileSync(new URL("../../extra-pages/intro/booking.js", import.meta.url), "utf8")
const siteConfig = { siteKey: "synthetic-site-key", action: "intro_booking" }
const startsAt = "2026-12-06T05:30:00.000Z"

const flush = () => new Promise((resolve) => setImmediate(resolve))

async function page({ scriptError = false, width = 330, onBooking, clock } = {}) {
  const fields = new Map()
  const events = new Map()
  const element = (id) => {
    if (!fields.has(id))
      fields.set(id, {
        hidden: false,
        disabled: id === "#booking-fields" || id === "#booking-submit",
        clientWidth: width,
        addEventListener: (type, callback) => events.set(id + ":" + type, callback),
        replaceChildren: () => {},
        add: () => {},
        reset: () => {},
      })
    return fields.get(id)
  }
  const payloads = []
  const scripts = []
  let options
  let resets = 0
  const window = {}
  runInNewContext(source, {
    window,
    document: {
      documentElement: { setAttribute: () => {} },
      querySelector: element,
      createElement: () => ({ remove: () => {} }),
      head: {
        append(script) {
          scripts.push(script.src)
          if (scriptError && scripts.length === 1) script.onerror()
          else {
            window.turnstile = {
              render: (_element, settings) => {
                options = settings
                return "widget"
              },
              reset: () => {
                resets++
              },
            }
            script.onload()
          }
        },
      },
    },
    localStorage: { getItem: () => "light" },
    Option: class {},
    FormData: class {
      get(name) {
        return { slot: startsAt, name: "访客", contact: "test@example.invalid", topic: "测试" }[
          name
        ]
      }
    },
    fetch: async (url, init) => {
      if (url.endsWith("/slots")) {
        return Response.json({ slots: [startsAt], challenge: siteConfig })
      }
      payloads.push(JSON.parse(init.body))
      if (onBooking) return onBooking(payloads.length)
      if (payloads.length === 1) throw new Error("lost response")
      return Response.json({ status: "pending", startsAt }, { status: 200 })
    },
    crypto,
    AbortSignal,
    Date: clock?.Date ?? Date,
    clearTimeout: clock?.clearTimeout ?? clearTimeout,
    setTimeout: clock?.setTimeout ?? setTimeout,
  })
  await flush()
  return {
    element,
    options: () => options,
    payloads,
    scripts,
    resets: () => resets,
    submit: () => events.get("#booking:submit")({ preventDefault() {} }),
    retry: () => events.get("#booking-verify-again:click")(),
  }
}

test("form waits for a challenge and reuses the booking UUID, not the token, on a lost response", async () => {
  const browser = await page()
  const submit = browser.element("#booking-submit")
  assert.equal(submit.disabled, true)
  await browser.submit()
  assert.deepEqual(browser.payloads, [])
  const challenge = browser.options()
  assert.equal(challenge.action, siteConfig.action)
  assert.equal(challenge["response-field"], false)
  assert.equal(challenge.size, "flexible")
  challenge.callback("first-token")
  assert.equal(submit.disabled, false)
  await browser.submit()
  await flush()
  assert.equal(submit.disabled, true)
  assert.equal(browser.resets(), 1)
  assert.match(browser.element("#status").textContent, /还没收到回执/)
  challenge.callback("next-token")
  await browser.submit()
  assert.equal(browser.payloads[0].requestId, browser.payloads[1].requestId)
  assert.deepEqual(
    browser.payloads.map((payload) => payload.challengeToken),
    ["first-token", "next-token"],
  )
  assert.equal(browser.element("#booking").hidden, true)
  assert.match(browser.element("#status").textContent, /北京时间.*待确认/)
})

test("script failure and expiry keep submission disabled and allow manual recovery", async () => {
  const browser = await page({ scriptError: true, width: 270 })
  const submit = browser.element("#booking-submit")
  const retry = browser.element("#booking-verify-again")
  assert.equal(retry.hidden, false)
  assert.equal(submit.disabled, true)
  await browser.retry()
  assert.deepEqual(
    browser.scripts,
    Array(2).fill("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"),
  )
  const challenge = browser.options()
  assert.equal(challenge.size, "compact")
  challenge.callback("about-to-expire")
  challenge["expired-callback"]()
  assert.equal(submit.disabled, true)
  assert.equal(retry.hidden, false)
  await browser.retry()
  challenge.callback("unexpired")
  assert.equal(retry.hidden, true)
  assert.equal(submit.disabled, false)
})

function fakeClock() {
  let now = Date.parse("2026-12-06T05:00:00Z")
  const timers = new Map()
  return {
    Date: class extends Date {
      static now() {
        return now
      }
    },
    setTimeout: (fn, delay) => {
      const timer = Symbol()
      timers.set(timer, { deadline: now + delay, fn })
      return timer
    },
    clearTimeout: (timer) => timers.delete(timer),
    advance(ms) {
      now += ms
      for (const [timer, { deadline, fn }] of [...timers]) {
        if (deadline > now) continue
        timers.delete(timer)
        fn()
      }
    },
  }
}

test("after a lost receipt and WAF 429, waits before new verification and recovers the same request", async () => {
  const clock = fakeClock()
  const browser = await page({
    clock,
    onBooking(attempt) {
      if (attempt === 1) throw new Error("committed response lost")
      // Includes a non-JSON WAF body to ensure rate limits don't depend on Worker JSON.
      if (attempt === 2)
        return new Response("<html>Too many requests</html>", {
          status: 429,
          headers: { "Retry-After": "10" },
        })
      return Response.json({ status: "pending", startsAt })
    },
  })
  const widget = browser.options()
  const submit = browser.element("#booking-submit")
  const retry = browser.element("#booking-verify-again")
  widget.callback("first")
  await browser.submit()
  await flush()
  assert.equal(browser.resets(), 1)
  widget.callback("second")
  await browser.submit()
  assert.equal(browser.resets(), 1)
  assert.match(browser.element("#status").textContent, /提交太频繁/)
  assert.equal(browser.element("#booking").hidden, false)
  assert.equal(submit.disabled, true)
  assert.equal(retry.hidden, true)
  widget["expired-callback"]()
  widget.callback("stale-token")
  clock.advance(9_999)
  await browser.retry()
  await browser.submit()
  assert.equal(retry.hidden, true)
  assert.equal(submit.disabled, true)
  assert.equal(browser.resets(), 1)
  assert.equal(browser.payloads.length, 2)
  clock.advance(1)
  assert.equal(retry.hidden, false)
  assert.equal(submit.disabled, true)
  assert.equal(browser.resets(), 1)
  await browser.retry()
  assert.equal(browser.resets(), 2)
  widget.callback("fresh")
  await browser.submit()
  assert.equal(new Set(browser.payloads.map((payload) => payload.requestId)).size, 1)
  assert.deepEqual(
    browser.payloads.map((payload) => payload.challengeToken),
    ["first", "second", "fresh"],
  )
  const logicalFields = browser.payloads.map(({ challengeToken, ...rest }) => rest)
  assert.deepEqual(logicalFields, Array(3).fill(logicalFields[0]))
  assert.equal(browser.element("#booking").hidden, true)
  assert.match(browser.element("#status").textContent, /北京时间.*待确认/)
})

test("rate-limit clocks honor an HTTP date and use a 10s fallback for missing or invalid headers", async () => {
  for (const value of [undefined, "not-a-date", "Sun, 06 Dec 2026 05:00:15 GMT"]) {
    const clock = fakeClock()
    const delay = value?.startsWith("Sun") ? 15_000 : 10_000
    const browser = await page({
      clock,
      onBooking: () =>
        new Response(null, {
          status: 429,
          headers: value ? { "Retry-After": value } : {},
        }),
    })
    browser.options().callback("token")
    await browser.submit()
    clock.advance(delay - 1)
    assert.equal(browser.element("#booking-verify-again").hidden, true, value)
    clock.advance(1)
    assert.equal(browser.element("#booking-verify-again").hidden, false, value)
    assert.equal(browser.resets(), 0)
    assert.equal(browser.payloads.length, 1)
  }
})
