const express = require('express')

const { fail } = require('./lib/response')
const { ensureUser } = require('./lib/user')
const { createLimiter } = require('./lib/limiter')

const handlers = {
  login: require('./modules/login'),
  family: require('./modules/family'),
  record: require('./modules/record'),
  stats: require('./modules/stats')
}

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '32kb' }))

// 单实例限流：每个 openid 每分钟最多 120 次请求
const allowRequest = createLimiter({ windowMs: 60000, max: 120 })

// 云托管调用（wx.cloud.callContainer）会由平台注入 X-WX-OPENID，客户端无法伪造；
// 公网直接访问时不带该请求头，一律拒绝。本地调试用 ALLOW_DEV_OPENID=1。
function openidOf(req) {
  const fromWechat = String(req.get('X-WX-OPENID') || '').trim()
  if (fromWechat) return fromWechat
  if (process.env.ALLOW_DEV_OPENID === '1') {
    return String(req.get('X-Dev-Openid') || (req.body && req.body.openid) || '').trim()
  }
  return ''
}

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'babycare-api' })
})

app.post('/api', async (req, res) => {
  const body = req.body || {}
  const openid = openidOf(req)
  if (!openid) return res.json(fail(401, '无法识别用户身份'))
  if (!allowRequest(openid)) return res.json(fail(429, '操作太频繁，请稍后再试'))

  const scope = String(body.scope || '')
  const action = String(body.action || '')
  const module = handlers[scope]
  const handler = module && module[action]
  if (typeof handler !== 'function') return res.json(fail(404, '接口不存在'))

  try {
    // login.init 内部自行建档，其余操作需要用户档案
    const user = scope === 'login' && action === 'init' ? null : await ensureUser(openid)
    const result = await handler(openid, body, user)
    res.json(result)
  } catch (err) {
    console.error(`[${scope}.${action}]`, err)
    if (err && (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_DB_ERROR')) {
      return res.json(fail(500, '数据库尚未初始化，请先执行 server/sql/schema.sql'))
    }
    if (err && (err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT')) {
      return res.json(fail(500, '数据库连接失败，请检查 MYSQL_* 环境变量'))
    }
    res.json(fail(500, '服务繁忙，请稍后再试'))
  }
})

// 请求体不是合法 JSON 时统一返回业务错误结构
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  console.error('[bad request]', err.message)
  res.json(fail(400, '请求格式不正确'))
})

const port = Number(process.env.PORT) || 80
app.listen(port, () => {
  console.log(`babycare-api listening on ${port}`)
})
