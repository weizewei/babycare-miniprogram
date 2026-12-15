const { query } = require('../lib/db')
const { ok, fail } = require('../lib/response')
const { cleanText } = require('../lib/validate')
const { findFamily } = require('../lib/context')
const { publicUser, publicFamily } = require('../lib/presenter')
const { ensureUser } = require('../lib/user')

const handlers = {
  // 登录态由微信维持，这里只做建档 + 拉取当前家庭
  async init(openid) {
    const user = await ensureUser(openid)
    const family = await findFamily(openid)
    return ok({
      user: publicUser(user),
      family: family ? publicFamily(family, openid) : null
    })
  },

  async updateProfile(openid, payload, current) {
    const user = current || (await ensureUser(openid))
    const nickName = cleanText(payload.nickName, 20)
    if (!nickName) return fail(400, '请输入昵称')

    const avatarUrl = typeof payload.avatarUrl === 'string' ? payload.avatarUrl.slice(0, 500) : ''
    if (avatarUrl && !/^(cloud:\/\/|https:\/\/)/.test(avatarUrl)) {
      return fail(400, '头像地址不合法')
    }

    await query('UPDATE users SET nick_name = ?, avatar_url = ?, updated_at = ? WHERE openid = ?', [
      nickName,
      avatarUrl,
      new Date(),
      openid
    ])
    // 同步家庭成员展示信息
    await query('UPDATE family_members SET nick_name = ?, avatar_url = ? WHERE openid = ?', [
      nickName,
      avatarUrl,
      openid
    ])

    return ok({ user: publicUser(Object.assign({}, user, { nickName, avatarUrl })) })
  }
}

module.exports = handlers
