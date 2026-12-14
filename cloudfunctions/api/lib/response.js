const ok = (data = null) => ({ code: 0, data })
const fail = (code, message) => ({ code, message })

module.exports = { ok, fail }
