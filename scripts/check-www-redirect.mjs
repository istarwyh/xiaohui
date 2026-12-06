import { pathToFileURL } from "node:url"

const apex = "https://xiaohui.cool"
const www = "https://www.xiaohui.cool"
const article = "/society/judge/" + encodeURIComponent("为什么事实讨论会变成人格攻击")
const paths = ["/", article + "?redirect_probe=%E4%B8%AD&repeat=1&repeat=2"]
const permanent = new Set([301, 308])

export async function verifyRedirects(fetchImpl = fetch, timeout = 20_000) {
  const request = async (url) => {
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(timeout),
    })
    // These checks need response headers, not downloads of the article.
    await response.body?.cancel()
    return {
      status: response.status,
      location: response.headers.get("location"),
      ray: response.headers.get("cf-ray"),
    }
  }

  return Promise.all(
    paths.map(async (path) => {
      const source = www + path
      const target = apex + path
      const [from, to] = await Promise.allSettled([request(source), request(target)])
      const errors = []
      if (from.status === "rejected") {
        errors.push(`www GET failed: ${from.reason}`)
      } else {
        if (!permanent.has(from.value.status)) {
          errors.push(`www returned ${from.value.status}, expected 301 or 308`)
        }
        if (from.value.location !== target) {
          errors.push(`location ${from.value.location ?? "(missing)"} != ${target}`)
        }
      }
      if (to.status === "rejected") {
        errors.push(`apex GET failed: ${to.reason}`)
      } else if (to.value.status !== 200) {
        errors.push(`apex returned ${to.value.status}, expected 200 without a second redirect`)
      }
      return {
        path,
        from: from.status === "fulfilled" ? from.value : null,
        to: to.status === "fulfilled" ? to.value : null,
        errors,
      }
    }),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = await verifyRedirects()
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2))
  if (results.some(({ errors }) => errors.length)) process.exitCode = 1
}
