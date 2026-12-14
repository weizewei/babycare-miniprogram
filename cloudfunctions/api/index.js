const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const { fail } = require('./lib/response')
const { ensureUser } = require('./lib/user')

const handlers = {
  login: require('./modules/login'),
  family: require('./modules/family'),
  record: require('./modules/record'),
  stats: require('./modules/stats')
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return fail(401, '无法识别用户身份')

  const scope = String(event.scope || '')
  const action = String(event.action || '')
  const module = handlers[scope]
  if (!module) return fail(404, '接口不存在')

  const handler = module[action]
  if (typeof handler !== 'function') return fail(404, '操作不存在')

  try {
    // login.init 内部自行建档，其余操作需要用户档案
    const user = scope === 'login' && action === 'init' ? null : await ensureUser(OPENID)
    return await handler(OPENID, event, user)
  } catch (err) {
    console.error(`[${scope}.${action}]`, err)
    const message = (err && err.message) || ''
    if (err && (err.errCode === -502005 || /not exist/i.test(message))) {
      return fail(500, '云数据库尚未初始化，请先按 README 创建集合')
    }
    return fail(500, '服务繁忙，请稍后再试')
  }
}
