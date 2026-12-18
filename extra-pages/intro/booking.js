(() => {
  const root = document.documentElement
  try {
    const savedTheme = localStorage.getItem("theme")
    const theme = savedTheme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    if (theme === "light" || theme === "dark") root.setAttribute("saved-theme", theme)
  } catch {
    // Browsing without local storage keeps the default visual theme.
  }

  const form = document.querySelector("#booking")
  const fields = document.querySelector("#booking-fields")
  const slot = document.querySelector("#slot")
  const status = document.querySelector("#status")
  const submit = document.querySelector("#booking-submit")
  const challenge = document.querySelector("#booking-challenge")
  const verification = document.querySelector("#booking-verification")
  const verifyAgain = document.querySelector("#booking-verify-again")
  let widget
  let siteConfig
  let challengeToken
  let loading
  let submitting = false
  let retryAt
  const fallbackRetryMs = 10_000 // Planned Free WAF mitigation window; confirm at rollout.

  function verificationState(message, canRetry = false, token = undefined) {
    // Ignore late callbacks from the previous challenge until the visitor starts a new one.
    if (retryAt !== undefined) return
    challengeToken = token
    submit.disabled = !token || submitting
    verification.textContent = message
    verifyAgain.hidden = !canRetry
  }

  function loadTurnstile() {
    if (window.turnstile?.render) return Promise.resolve(window.turnstile)
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const script = document.createElement("script")
        const done = (error) => {
          clearTimeout(timer)
          script.onload = script.onerror = null
          if (error) {
            script.remove()
            reject(new Error("turnstile_unavailable"))
          } else resolve(window.turnstile)
        }
        const timer = setTimeout(() => done(true), 15_000)
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        script.async = true
        script.onload = () => done(!window.turnstile?.render)
        script.onerror = () => done(true)
        document.head.append(script)
      }).catch((error) => {
        loading = undefined
        throw error
      })
    }
    return loading
  }

  async function startVerification() {
    if (retryAt !== undefined && Date.now() < retryAt) return
    retryAt = undefined
    verificationState("正在加载人机验证…")
    try {
      const turnstile = await loadTurnstile()
      if (widget !== undefined) {
        turnstile.reset(widget)
        return
      }
      widget = turnstile.render(challenge, {
        sitekey: siteConfig.siteKey,
        action: siteConfig.action,
        size: challenge.clientWidth < 300 ? "compact" : "flexible",
        "response-field": false,
        "refresh-expired": "manual",
        "refresh-timeout": "manual",
        retry: "never",
        callback: (token) => verificationState("人机验证通过，可以提交预约。", false, token),
        "expired-callback": () => verificationState("验证已过期，请重试验证。", true),
        "timeout-callback": () => verificationState("验证超时，请重试验证。", true),
        "error-callback": () => {
          verificationState("暂时无法完成验证，请重试。", true)
          return true
        },
      })
    } catch {
      verificationState("无法加载人机验证，请重试。", true)
    }
  }

  function waitToRetry(header) {
    const now = Date.now()
    const value = header?.trim() ?? ""
    const delay = /^[0-9]+$/.test(value)
      ? Number(value) * 1000
      : /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value)
        ? Math.max(0, Date.parse(value) - now)
        : NaN
    verificationState("")
    const unlockAt = now + (Number.isSafeInteger(delay) && delay <= Number.MAX_SAFE_INTEGER - now
      ? delay
      : fallbackRetryMs)
    retryAt = unlockAt
    status.textContent = "提交太频繁，请稍等。填写内容已保留，请不要刷新或改动。"

    const unlock = () => {
      if (retryAt !== unlockAt) return
      const remaining = unlockAt - Date.now()
      if (remaining > 0) {
        setTimeout(unlock, Math.min(remaining, 2_147_483_647))
        return
      }
      status.textContent = "可以重新验证后再提交。同一预约不会重复占用时段。"
      verifyAgain.hidden = false
    }
    unlock()
  }

  verifyAgain.addEventListener("click", startVerification)
  const time = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "full", timeStyle: "short", timeZone: "Asia/Shanghai", hourCycle: "h23",
  })
  async function loadSlots() {
    fields.disabled = true
    slot.replaceChildren()
    try {
      const response = await fetch("/api/intro/slots", { signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw new Error()
      const { slots, challenge: config } = await response.json()
      if (!Array.isArray(slots)) throw new Error()
      if (!slots.length) return "目前没有可预约时段，请过段时间再来看看。"
      if (typeof config?.siteKey !== "string" || config.action !== "intro_booking") throw new Error()
      siteConfig = config
      slot.add(new Option("请选择时间", ""))
      for (const date of slots) slot.add(new Option(time.format(new Date(date)), date))
      fields.disabled = false
      void startVerification()
      return "时段以北京时间显示。"
    } catch {
      return "预约暂不可用，暂时无法提交，请稍后再试。"
    }
  }

  let lastSubmission
  form.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (fields.disabled || !challengeToken) return
    const token = challengeToken
    submitting = true
    verificationState("")
    const data = new FormData(form)
    fields.disabled = true
    status.textContent = "正在提交…"
    let restartVerification = true
    try {
      const payload = {
        startsAt: data.get("slot"),
        name: data.get("name"),
        contact: data.get("contact"),
        topic: data.get("topic"),
      }
      const fieldsJson = JSON.stringify(payload)
      if (lastSubmission?.fieldsJson !== fieldsJson) {
        lastSubmission = { fieldsJson, requestId: crypto.randomUUID() }
      }
      const response = await fetch("/api/intro/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload, requestId: lastSubmission.requestId, challengeToken: token,
        }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 429) {
        restartVerification = false
        fields.disabled = false
        waitToRetry(response.headers.get("Retry-After"))
        return
      }
      if (response.status === 409) {
        restartVerification = false
        lastSubmission = undefined
        status.textContent = "这个时段已不可用。 " + (await loadSlots())
        return
      }
      if (response.status === 403) {
        fields.disabled = false
        status.textContent = "人机验证未通过。填写内容已保留，请完成新验证后再提交。"
        return
      }
      if (response.status === 400) {
        fields.disabled = false
        status.textContent = "请检查姓名、联系方式和问题后再提交。"
        return
      }
      if (response.status !== 201 && response.status !== 200) throw new Error()
      const receipt = await response.json()
      if (receipt.status !== "pending") throw new Error()
      lastSubmission = undefined
      restartVerification = false
      form.reset()
      form.hidden = true
      status.textContent = `已收到预约：${time.format(new Date(receipt.startsAt))}（北京时间，UTC+8）。状态：待确认，请留意你填写的联系方式。`
    } catch {
      fields.disabled = false
      status.textContent = "还没收到回执。请不要刷新或改动填写内容，完成新验证后再提交；如果已经预约，不会重复占用。"
    } finally {
      submitting = false
      if (restartVerification) void startVerification()
      else submit.disabled = !challengeToken
    }
  })

  loadSlots().then((message) => { status.textContent = message })
})()
