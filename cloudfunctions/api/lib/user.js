const { users } = require('./db')
const { DEFAULT_NICKNAME } = require('./presenter')

// 保证用户档案存在（云函数写入不会自动带 _openid，所以显式存 openid）
async function ensureUser(openid) {
  const res = await users.where({ openid }).limit(1).get()
  if (res.data[0]) return res.data[0]
  const now = new Date()
  const data = {
    openid,
    nickName: DEFAULT_NICKNAME,
    avatarUrl: '',
    createdAt: now,
    updatedAt: now
  }
  const added = await users.add({ data })
  return Object.assign({ _id: added._id }, data)
}

module.exports = { ensureUser }
