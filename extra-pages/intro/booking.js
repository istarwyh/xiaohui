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
  const time = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "full", timeStyle: "short", timeZone: "Asia/Shanghai", hourCycle: "h23",
  })
  async function loadSlots() {
    fields.disabled = true
    slot.replaceChildren()
    try {
      const response = await fetch("/api/intro/slots", { signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw new Error()
      const { slots } = await response.json()
      if (!Array.isArray(slots)) throw new Error()
      if (!slots.length) return "目前没有可预约时段，请过段时间再来看看。"
      slot.add(new Option("请选择时间", ""))
      for (const date of slots) slot.add(new Option(time.format(new Date(date)), date))
      fields.disabled = false
      return "时段以北京时间显示。"
    } catch {
      return "预约暂不可用，暂时无法提交，请稍后再试。"
    }
  }

  let lastSubmission
  form.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (fields.disabled) return
    const data = new FormData(form)
    fields.disabled = true
    status.textContent = "正在提交…"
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
        body: JSON.stringify({ ...payload, requestId: lastSubmission.requestId }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 409) {
        lastSubmission = undefined
        status.textContent = "这个时段已不可用。 " + (await loadSlots())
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
      form.reset()
      form.hidden = true
      status.textContent = `已收到预约：${time.format(new Date(receipt.startsAt))}（北京时间，UTC+8）。状态：待确认，请留意你填写的联系方式。`
    } catch {
      fields.disabled = false
      status.textContent = "还没收到回执。请不要刷新或改动填写内容，直接再点一次提交；如果已经预约，不会重复占用。"
    }
  })

  loadSlots().then((message) => { status.textContent = message })
})()
