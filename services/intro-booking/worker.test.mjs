import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import worker, { handleBooking } from "./worker.mjs"

const now = Date.parse("2026-12-05T10:23:12.000Z")
const at = "2026-12-06T01:00:00.000Z"
const token = "synthetic-owner-token-for-tests-only"
const origin = "https://xiaohui.example"
const input = {
  startsAt: at,
  requestId: crypto.randomUUID(),
  name: "访客",
  contact: "test@example.invalid",
  topic: "Agent 运行验收",
}

function harness(t) {
  const db = new DatabaseSync(":memory:")
  t.after(() => db.close())
  db.exec("PRAGMA foreign_keys = ON")
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"))
  const env = {
    BOOKING_OWNER_TOKEN: token,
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
    )
  }
  const post = (path, body, options) => request("POST", path, body, options)
  const get = (path, options) => request("GET", path, undefined, options)
  return { db, env, post, get }
}

test("a visitor sees only published Shanghai slots, reserves and receives a private receipt", async (t) => {
  const { get, post } = harness(t)
  assert.deepEqual(await (await get("/slots")).json(), { timezone: "Asia/Shanghai", slots: [] })
  assert.equal((await post("/owner/slots", { startsAt: at }, { secret: token })).status, 201)
  assert.deepEqual(await (await get("/slots")).json(), { timezone: "Asia/Shanghai", slots: [at] })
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
  const { requestId, ...details } = input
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
  assert.deepEqual(await (await get("/slots")).json(), { timezone: "Asia/Shanghai", slots: [] })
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
  assert.equal((await post("/bookings", { ...input, topic: "a".repeat(5000) })).status, 400)
  assert.equal((await post("/bookings", { ...input, name: " \t " })).status, 400)
  const past = "2026-12-05T10:00:00.000Z"
  db.prepare("INSERT INTO intro_slots VALUES(?)").run(Date.parse(past))
  assert.equal((await post("/bookings", { ...input, startsAt: past })).status, 409)
  assert.deepEqual((await (await get("/slots")).json()).slots, [])
})

test("a lost response can be retried without revealing a receipt to a competing submission", async (t) => {
  const { db, post } = harness(t)
  await post("/owner/slots", { startsAt: at }, { secret: token })
  const first = await post("/bookings", input)
  assert.equal(first.status, 201)
  const retry = await post("/bookings", input)
  assert.equal(retry.status, 200)
  assert.deepEqual(await first.json(), await retry.json())
  for (const body of [
    { ...input, requestId: crypto.randomUUID() },
    { ...input, contact: "other@example.invalid" },
  ]) {
    const conflict = await post("/bookings", body)
    assert.equal(conflict.status, 409)
    assert.deepEqual(await conflict.json(), { error: "slot_unavailable" })
  }
  const another = "2026-12-06T02:00:00.000Z"
  await post("/owner/slots", { startsAt: another }, { secret: token })
  assert.equal((await post("/bookings", { ...input, startsAt: another })).status, 409)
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
