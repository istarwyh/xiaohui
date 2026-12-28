const prefix = "/api/intro"
const minute = 60_000
const day = 24 * 60 * minute
const quarter = 15 * minute
const bookingWindow = 30 * day
const retention = 30 * day
const timezone = "Asia/Shanghai"
const challengeAction = "intro_booking"
const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

const header = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
}
const json = (body, status = 200) => Response.json(body, { status, headers: header })
const error = (reason, status) => json({ error: reason }, status)
const iso = (time) => new Date(time).toISOString()

function slotTime(value) {
  // Accept canonical UTC timestamps only; the UI formats these in Shanghai time.
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value))
    return null
  const date = Date.parse(value)
  return Number.isSafeInteger(date) && date % quarter === 0 && iso(date) === value ? date : null
}

function field(value, max) {
  if (typeof value !== "string") return null
  const text = value.trim()
  return text && text.length <= max && !/[\x00-\x1f\x7f]/.test(text) ? text : null
}

async function requestBody(request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return null
  const reader = request.body?.getReader()
  if (!reader) return null
  const input = new Uint8Array(8192)
  let written = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (written + value.length > input.length) {
        await reader.cancel()
        return null
      }
      input.set(value, written)
      written += value.length
    }
    const result = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(input.subarray(0, written)),
    )
    return result && typeof result === "object" && !Array.isArray(result) ? result : null
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

async function owner(request, secret) {
  const auth = request.headers.get("authorization")
  if (
    typeof secret !== "string" ||
    secret.length < 32 ||
    !auth?.startsWith("Bearer ") ||
    auth.length > 512
  )
    return false
  const digest = (value) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  const a = new Uint8Array(await digest(auth.slice(7)))
  const b = new Uint8Array(await digest(secret))
  return a.reduce((diff, value, i) => diff | (value ^ b[i]), 0) === 0
}

async function turnstile(token, secret, hostname, verifyFetch) {
  if (!field(token, 2048)) return error("verification_required", 403)
  try {
    const response = await verifyFetch(siteverify, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    })
    if (!response.ok) return error("verification_unavailable", 503)
    const verdict = await response.json()
    if (
      typeof verdict?.success !== "boolean" ||
      verdict["error-codes"]?.some((code) =>
        ["internal-error", "missing-input-secret", "invalid-input-secret"].includes(code),
      )
    )
      return error("verification_unavailable", 503)
    if (
      verdict.success !== true ||
      verdict.hostname !== hostname ||
      verdict.action !== challengeAction
    )
      return error("verification_required", 403)
    return null
  } catch {
    return error("verification_unavailable", 503)
  }
}

export async function handleBooking(request, env, now = Date.now(), verifyFetch = fetch) {
  const url = new URL(request.url)
  const route = `${request.method} ${url.pathname}`
  if (!env.BOOKING_DB) return error("booking_unavailable", 503)
  const sql = (statement, ...params) => env.BOOKING_DB.prepare(statement).bind(...params)
  const windowEnd = now + bookingWindow
  try {
    const { TURNSTILE_SITE_KEY: siteKey, TURNSTILE_SECRET_KEY: challengeSecret } = env
    const challengeConfigured = field(siteKey, 256) && field(challengeSecret, 512)
    if (route === `GET ${prefix}/slots`) {
      if (!challengeConfigured) return error("booking_unavailable", 503)
      const { results } = await sql(
        `SELECT starts_at FROM intro_slots WHERE starts_at > ? AND starts_at <= ?
         AND NOT EXISTS (SELECT 1 FROM intro_bookings WHERE intro_bookings.starts_at = intro_slots.starts_at)
         ORDER BY starts_at LIMIT 200`,
        now,
        windowEnd,
      ).all()
      return json({
        timezone,
        slots: results.map((slot) => iso(slot.starts_at)),
        challenge: { siteKey, action: challengeAction },
      })
    }
    if (route === `POST ${prefix}/bookings`) {
      if (request.headers.get("origin") !== url.origin) return error("invalid_origin", 403)
      if (!challengeConfigured) return error("booking_unavailable", 503)
      const body = await requestBody(request)
      const startsAt = slotTime(body?.startsAt)
      const requestId = body?.requestId
      const name = field(body?.name, 80)
      const contact = field(body?.contact, 160)
      const topic = field(body?.topic, 500)
      if (
        startsAt === null ||
        typeof requestId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId) ||
        !name ||
        !contact ||
        !topic
      )
        return error("invalid_booking", 400)
      const rejected = await turnstile(
        body.challengeToken,
        challengeSecret,
        url.hostname,
        verifyFetch,
      )
      if (rejected) return rejected
      // The browser generates a private, high-entropy UUID for a single submission.
      // A retry can recover only the original minimal receipt with the exact same details.
      const [insert, lookup] = await env.BOOKING_DB.batch([
        sql(
          `INSERT INTO intro_bookings (starts_at, id, name, contact, topic, created_at)
           SELECT starts_at, ?, ?, ?, ?, ? FROM intro_slots
           WHERE starts_at = ? AND starts_at > ? AND starts_at <= ?
           ON CONFLICT DO NOTHING`,
          requestId,
          name,
          contact,
          topic,
          now,
          startsAt,
          now,
          windowEnd,
        ),
        sql(
          `SELECT id, starts_at FROM intro_bookings
           WHERE id = ? AND starts_at = ? AND name = ? AND contact = ? AND topic = ?`,
          requestId,
          startsAt,
          name,
          contact,
          topic,
        ),
      ])
      const row = lookup.results[0]
      if (!row) return error("slot_unavailable", 409)
      return json(
        { id: row.id, startsAt: iso(row.starts_at), timezone, status: "pending" },
        insert.meta.changes === 1 ? 201 : 200,
      )
    }

    if (!url.pathname.startsWith(`${prefix}/owner/`)) return error("not_found", 404)
    if (!(await owner(request, env.BOOKING_OWNER_TOKEN))) return error("unauthorized", 401)
    if (route === `GET ${prefix}/owner/bookings`) {
      const { results } = await sql(
        `SELECT id, starts_at, name, contact, topic, confirmed_at FROM intro_bookings
         WHERE starts_at >= ? ORDER BY starts_at`,
        now - retention,
      ).all()
      return json({
        timezone,
        bookings: results.map((row) => ({
          id: row.id,
          startsAt: iso(row.starts_at),
          name: row.name,
          contact: row.contact,
          topic: row.topic,
          status: row.confirmed_at === null ? "pending" : "confirmed",
        })),
      })
    }
    if (route === `POST ${prefix}/owner/slots`) {
      const body = await requestBody(request)
      const startsAt = slotTime(body?.startsAt)
      if (startsAt === null || startsAt <= now || startsAt > windowEnd)
        return error("invalid_slot", 400)
      await sql(
        "INSERT INTO intro_slots (starts_at) VALUES (?) ON CONFLICT DO NOTHING",
        startsAt,
      ).run()
      return json({ startsAt: iso(startsAt), timezone }, 201)
    }
    if (route === `POST ${prefix}/owner/confirm`) {
      const body = await requestBody(request)
      if (typeof body?.id !== "string" || !/^[a-f0-9-]{36}$/.test(body.id))
        return error("invalid_id", 400)
      const { meta } = await sql(
        "UPDATE intro_bookings SET confirmed_at = COALESCE(confirmed_at, ?) WHERE id = ? AND starts_at > ?",
        now,
        body.id,
        now,
      ).run()
      if (meta.changes !== 1) return error("booking_unavailable", 404)
      return json({ id: body.id, status: "confirmed" })
    }
    return error("not_found", 404)
  } catch {
    // Do not echo SQL, binding values, contact details or platform error payloads.
    return error("booking_unavailable", 503)
  }
}

export default {
  fetch: (request, env) => handleBooking(request, env),
  async scheduled(_event, env) {
    // Failed cleanup remains visible as a failed Worker invocation without response bodies or PII.
    await env.BOOKING_DB.prepare("DELETE FROM intro_bookings WHERE starts_at < ?")
      .bind(Date.now() - retention)
      .run()
    await env.BOOKING_DB.prepare("DELETE FROM intro_slots WHERE starts_at < ?")
      .bind(Date.now() - retention)
      .run()
  },
}
