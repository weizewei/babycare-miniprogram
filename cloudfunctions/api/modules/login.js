const { ok, fail } = require('../lib/response')
const { users, families } = require('../lib/db')
const { cleanText } = require('../lib/validate')
const { findFamily } = require('../lib/context')
const { publicUser, publicFamily } = require('../lib/presenter')
const { ensureUser } = require('../lib/user')

const handlers = {
  // 登录态由微信自动维持，这里只做建档 + 拉取当前家庭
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

    await users.where({ openid }).update({
      data: { nickName, avatarUrl, updatedAt: new Date() }
    })

    // 同步家庭成员展示信息
    const family = await findFamily(openid)
    if (family) {
      const members = (family.members || []).map((m) =>
        m.openid === openid ? Object.assign({}, m, { nickName, avatarUrl }) : m
      )
      await families.where({ _id: family._id }).update({
        data: { members, updatedAt: new Date() }
      })
    }

    return ok({ user: publicUser(Object.assign({}, user, { nickName, avatarUrl })) })
  }
}

module.exports = handlers
