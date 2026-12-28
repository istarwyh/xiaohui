import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import worker, { handleBooking } from "./worker.mjs"

const now = Date.parse("2026-12-05T10:23:12.000Z")
const at = "2026-12-06T01:00:00.000Z"
const token = "synthetic-owner-token-for-tests-only"
const origin = "https://xiaohui.example"
const challenge = { siteKey: "synthetic-site-key", action: "intro_booking" }
const challengeSecret = "synthetic-turnstile-secret"
const good = { success: true, hostname: new URL(origin).hostname, action: challenge.action }
const input = {
  startsAt: at,
  requestId: crypto.randomUUID(),
  name: "访客",
  contact: "test@example.invalid",
  topic: "Agent 运行验收",
  challengeToken: "synthetic-token",
}

function harness(t, verifyFetch = async () => Response.json(good)) {
  const db = new DatabaseSync(":memory:")
  t.after(() => db.close())
  db.exec("PRAGMA foreign_keys = ON")
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"))
  const env = {
    BOOKING_OWNER_TOKEN: token,
    TURNSTILE_SITE_KEY: challenge.siteKey,
    TURNSTILE_SECRET_KEY: challengeSecret,
    BOOKING_DB: {
      async batch(statements) {
        db.exec("BEGIN")
        try {
          const result = statements.map((statement) => statement.execute())
          db.exec("COMMIT")
          return result
        } catch (error) {
          db.exec("ROLLBACK")
          throw error
        }
      },
      prepare(source) {
        return {
          bind(...values) {
            const statement = db.prepare(source)
            return {
              execute: () =>
                source.startsWith("SELECT")
                  ? { results: statement.all(...values) }
                  : { meta: statement.run(...values) },
              all: async () => ({ results: statement.all(...values) }),
              run: async () => ({ meta: statement.run(...values) }),
            }
          },
        }
      },
    },
  }
  const request = (method, path, body, { secret, siteOrigin = origin } = {}) => {
    const headers = { Origin: siteOrigin, "Content-Type": "application/json" }
    if (secret) headers.Authorization = `Bearer ${secret}`
    return handleBooking(
      new Request(origin + "/api/intro" + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
      now,
      verifyFetch,
    )
  }
  const post = (path, body, options) => request("POST", path, body, options)
  const get = (path, options) => request("GET", path, undefined, options)
  return { db, env, post, get }
}

test("a visitor sees only published Shanghai slots, reserves and receives a private receipt", async (t) => {
  const { get, post } = harness(t)
  assert.deepEqual(await (await get("/slots")).json(), {
    timezone: "Asia/Shanghai",
    slots: [],
    challenge,
  })
  assert.equal((await post("/owner/slots", { startsAt: at }, { secret: token })).status, 201)
  assert.deepEqual(await (await get("/slots")).json(), {
    timezone: "Asia/Shanghai",
    slots: [at],
    challenge,
  })
  const response = await post("/bookings", input)
  assert.equal(response.status, 201)
  assert.equal(response.headers.get("cache-control"), "no-store")
  const receipt = await response.json()
  assert.deepEqual(receipt, {
    id: receipt.id,
    status: "pending",
    startsAt: at,
    timezone: "Asia/Shanghai",
  })
  assert.equal((await get("/owner/bookings")).status, 401)
  assert.equal((await get("/owner/bookings", { secret: "wrong" })).status, 401)
  const owner = await (await get("/owner/bookings", { secret: token })).json()
  const { requestId, challengeToken: _challengeToken, ...details } = input
  assert.equal(receipt.id, requestId)
  assert.deepEqual(owner.bookings[0], { ...details, id: receipt.id, status: "pending" })
  for (let i = 0; i < 2; i++) {
    const confirmed = await post("/owner/confirm", { id: receipt.id }, { secret: token })
    assert.equal(confirmed.status, 200)
    assert.equal((await confirmed.json()).status, "confirmed")
  }
  assert.equal(
    (await (await get("/owner/bookings", { secret: token })).json()).bookings[0].status,
    "confirmed",
  )
  assert.deepEqual(await (await get("/slots")).json(), {
    timezone: "Asia/Shanghai",
    slots: [],
    challenge,
  })
})

test("competing requests hold one SQLite slot; a second reservation cannot overwrite it", async (t) => {
  const { db, post } = harness(t)
  await post("/owner/slots", { startsAt: at }, { secret: token })
  const result = await Promise.all([
    post("/bookings", input),
    post("/bookings", { ...input, requestId: crypto.randomUUID(), name: "第二位访客" }),
    post("/bookings", { ...input, requestId: crypto.randomUUID(), name: "第三位访客" }),
  ])
  assert.deepEqual(result.map((response) => response.status).sort(), [201, 409, 409])
  assert.equal(db.prepare("SELECT COUNT(*) AS total FROM intro_bookings").get().total, 1)
})

test("rejects forged origins, private endpoints, unknown, expired and malformed slots, and oversized payloads", async (t) => {
  const { db, get, post } = harness(t)
  assert.equal((await post("/owner/slots", { startsAt: at })).status, 401)
  assert.equal(
    (await post("/bookings", input, { siteOrigin: "https://other.example" })).status,
    403,
  )
  assert.equal((await post("/bookings", input)).status, 409)
  assert.equal(
    (await post("/bookings", { ...input, startsAt: "2026-12-31T19:52:00.000Z" })).status,
    400,
  )
  assert.equal(
    (await post("/bookings", { ...input, startsAt: "2026-02-30T10:00:00.000Z" })).status,
    400,
  )
  assert.equal((await post("/bookings", { ...input, topic: "a".repeat(9000) })).status, 400)
  assert.equal((await post("/bookings", { ...input, name: " \t " })).status, 400)
  const past = "2026-12-05T10:00:00.000Z"
  db.prepare("INSERT INTO intro_slots VALUES(?)").run(Date.parse(past))
  assert.equal((await post("/bookings", { ...input, startsAt: past })).status, 409)
  assert.deepEqual((await (await get("/slots")).json()).slots, [])
})

test("a lost response can be retried without revealing a receipt to a competing submission", async (t) => {
  const spent = new Set()
  const { db, post } = harness(t, async (url, init) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify")
    assert.equal(init.method, "POST")
    assert.equal(init.redirect, "error")
    assert.ok(init.signal instanceof AbortSignal)
    const data = JSON.parse(init.body)
    assert.deepEqual(data, { secret: challengeSecret, response: data.response })
    if (spent.has(data.response))
      return Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] })
    spent.add(data.response)
    return Response.json(good)
  })
  await post("/owner/slots", { startsAt: at }, { secret: token })
  const first = await post("/bookings", input)
  assert.equal(first.status, 201)
  assert.equal((await post("/bookings", input)).status, 403)
  const retry = await post("/bookings", { ...input, challengeToken: "fresh-token" })
  assert.equal(retry.status, 200)
  assert.deepEqual(await first.json(), await retry.json())
  for (const body of [
    { ...input, requestId: crypto.randomUUID() },
    { ...input, contact: "other@example.invalid" },
  ]) {
    const conflict = await post("/bookings", { ...body, challengeToken: crypto.randomUUID() })
    assert.equal(conflict.status, 409)
    assert.deepEqual(await conflict.json(), { error: "slot_unavailable" })
  }
  const another = "2026-12-06T02:00:00.000Z"
  await post("/owner/slots", { startsAt: another }, { secret: token })
  assert.equal(
    (await post("/bookings", { ...input, startsAt: another, challengeToken: "another-token" }))
      .status,
    409,
  )
  assert.equal((await post("/bookings", { ...input, requestId: "guess-me" })).status, 400)
  assert.equal(db.prepare("SELECT COUNT(*) AS total FROM intro_bookings").get().total, 1)
})

test("API unavailable without D1 is not a successful reservation", async () => {
  const request = new Request(origin + "/api/intro/slots")
  const response = await handleBooking(request, {})
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: "booking_unavailable" })
})

test("scheduled cleanup removes only bookings and slots older than the booked-time cutoff", async (t) => {
  const { db, env } = harness(t)
  const quarter = 15 * 60_000
  const fixedNow = Date.parse("2026-12-06T03:00:00.000Z")
  const cutoff = fixedNow - 30 * 86_400_000
  t.mock.method(Date, "now", () => fixedNow)
  const slots = db.prepare("INSERT INTO intro_slots (starts_at) VALUES (?)")
  const bookings = db.prepare(
    "INSERT INTO intro_bookings (starts_at, id, name, contact, topic, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
  for (const timing of [cutoff - quarter, cutoff, cutoff + quarter]) {
    slots.run(timing)
    bookings.run(
      timing,
      String(timing),
      "Test visitor",
      "test@example.invalid",
      "test",
      timing - quarter,
    )
  }

  await worker.scheduled({}, env)

  const remaining = [cutoff, cutoff + quarter]
  for (const table of ["intro_bookings", "intro_slots"]) {
    assert.deepEqual(
      db
        .prepare(`SELECT starts_at FROM ${table} ORDER BY starts_at`)
        .all()
        .map((row) => row.starts_at),
      remaining,
    )
  }
})

test("public booking fails closed when challenge config is absent; owner access stays separate", async (t) => {
  let called = false
  const { env, db, post, get } = harness(t, async () => {
    called = true
    return Response.json(good)
  })
  delete env.TURNSTILE_SECRET_KEY
  assert.equal((await get("/slots")).status, 503)
  assert.equal((await post("/bookings", input)).status, 503)
  assert.equal((await post("/owner/slots", { startsAt: at }, { secret: token })).status, 201)
  assert.equal((await get("/owner/bookings", { secret: token })).status, 200)
  assert.equal(called, false)
  assert.equal(db.prepare("SELECT COUNT(*) AS total FROM intro_bookings").get().total, 0)
})

test("invalid tokens, wrong hostname or action, and verification outages cannot create bookings", async (t) => {
  let calls = 0
  let response
  const { db, post } = harness(t, async () => {
    calls++
    if (response instanceof Error) throw response
    return response
  })
  await post("/owner/slots", { startsAt: at }, { secret: token })
  for (const challengeToken of [undefined, "", "a".repeat(2049)]) {
    assert.equal((await post("/bookings", { ...input, challengeToken })).status, 403)
  }
  assert.equal(calls, 0)
  for (const [answer, status] of [
    [Response.json({ success: false, "error-codes": ["invalid-input-response"] }), 403],
    [Response.json({ ...good, hostname: "other.example" }), 403],
    [Response.json({ ...good, action: "other_action" }), 403],
    [Response.json({ success: false, "error-codes": ["invalid-input-secret"] }), 503],
    [Response.json({}), 503],
    [new Response("upstream error", { status: 502 }), 503],
    [new Error("network failure"), 503],
  ]) {
    response = answer
    const reply = await post("/bookings", input)
    assert.equal(reply.status, status)
    assert.deepEqual(await reply.json(), {
      error: status === 403 ? "verification_required" : "verification_unavailable",
    })
    assert.equal(db.prepare("SELECT COUNT(*) AS total FROM intro_bookings").get().total, 0)
  }
})

test("accepts the maximum token size with Chinese booking fields without sending form details to Siteverify", async (t) => {
  const maxToken = "a".repeat(2048)
  const { post } = harness(t, async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { secret: challengeSecret, response: maxToken })
    return Response.json(good)
  })
  await post("/owner/slots", { startsAt: at }, { secret: token })
  const reply = await post("/bookings", {
    ...input,
    challengeToken: maxToken,
    name: "名".repeat(80),
    contact: "字".repeat(160),
    topic: "话".repeat(500),
  })
  assert.equal(reply.status, 201)
})
