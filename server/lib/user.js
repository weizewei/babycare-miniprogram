const { query } = require('./db')
const { DEFAULT_NICKNAME } = require('./presenter')

// 保证用户档案存在（openid 由服务端从微信请求头获取，客户端不可指定）
async function ensureUser(openid) {
  const now = new Date()
  await query(
    'INSERT IGNORE INTO users (openid, nick_name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [openid, DEFAULT_NICKNAME, '', now, now]
  )
  const rows = await query(
    'SELECT openid, nick_name AS nickName, avatar_url AS avatarUrl, created_at AS createdAt FROM users WHERE openid = ? LIMIT 1',
    [openid]
  )
  return rows[0]
}

module.exports = { ensureUser }
