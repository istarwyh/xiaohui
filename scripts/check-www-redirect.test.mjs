import assert from "node:assert/strict"
import { test } from "node:test"
import { verifyRedirects } from "./check-www-redirect.mjs"

function fixture({ code = 301, changeLocation = (value) => value, apex = 200 } = {}) {
  return async (href, options) => {
    assert.equal(options.method, "GET")
    assert.equal(options.redirect, "manual")
    assert(options.signal instanceof AbortSignal)
    const url = new URL(href)
    if (url.hostname === "www.xiaohui.cool") {
      url.hostname = "xiaohui.cool"
      return new Response(null, {
        status: code,
        headers: { location: changeLocation(url.href), "cf-ray": "sample" },
      })
    }
    assert.equal(url.hostname, "xiaohui.cool")
    return new Response(null, { status: apex })
  }
}

test("accepts a single 301 or 308 preserving encoded, repeated query parameters", async () => {
  for (const code of [301, 308]) {
    const result = await verifyRedirects(fixture({ code }))
    assert(result.every((probe) => probe.errors.length === 0))
    assert.match(result[1].from.location, /redirect_probe=%E4%B8%AD&repeat=1&repeat=2$/)
    assert.equal(result[0].from.ray, "sample")
  }
})

test("rejects 522 and temporary redirects", async () => {
  for (const code of [522, 302]) {
    const result = await verifyRedirects(fixture({ code }))
    assert(result.every((probe) => probe.errors.some((error) => error.includes(String(code)))))
  }
})

test("rejects a rewritten path, a dropped query, a loop and a down apex", async () => {
  const result = await verifyRedirects(
    fixture({ changeLocation: () => "https://www.xiaohui.cool/", apex: 503 }),
  )
  assert(result.every((probe) => probe.errors.length === 2))
  const query = await verifyRedirects(fixture({ changeLocation: (href) => href.split("?")[0] }))
  assert.deepEqual(
    query.map((probe) => probe.errors.length),
    [0, 1],
  )
})

test("records a request failure without suppressing the other hosts or paths", async () => {
  const fetchImpl = fixture()
  const result = await verifyRedirects((href, options) => {
    if (href === "https://www.xiaohui.cool/") throw new Error("TLS failed")
    return fetchImpl(href, options)
  })
  assert.match(result[0].errors[0], /TLS failed/)
  assert.equal(result[0].to.status, 200)
  assert.deepEqual(result[1].errors, [])
})
