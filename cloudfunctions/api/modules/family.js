const { ok, fail } = require('../lib/response')
const { db, families, records } = require('../lib/db')
const { cleanText, pick, isDateKey } = require('../lib/validate')
const { findFamily, isOwner, isMember } = require('../lib/context')
const { publicFamily } = require('../lib/presenter')

const MAX_MEMBERS = 8
const INVITE_TTL = 72 * 3600 * 1000
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const GENDERS = ['boy', 'girl', '']

function generateCode(length = 6) {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  }
  return code
}

async function uniqueCode() {
  for (let i = 0; i < 5; i++) {
    const code = generateCode()
    const res = await families.where({ inviteCode: code }).count()
    if (!res.total) return code
  }
  // 极小概率碰撞，退化为 8 位
  return generateCode(8)
}

function sanitizeCode(input) {
  return cleanText(input, 12).toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function checkBirthday(value) {
  if (!isDateKey(value)) return '生日格式应为 YYYY-MM-DD'
  if (Date.parse(value) > Date.now() + 86400000) return '生日不能晚于今天'
  return ''
}

const handlers = {
  async create(openid, payload, user) {
    const current = await findFamily(openid)
    if (current) return fail(409, '你已加入一个家庭，请先退出')

    const name = cleanText(payload.name, 20) || '宝宝的家'
    const babyName = cleanText(payload.babyName, 12)
    if (!babyName) return fail(400, '请填写宝宝昵称')

    const babyBirthday = payload.babyBirthday || ''
    const birthdayError = checkBirthday(babyBirthday)
    if (birthdayError) return fail(400, birthdayError)

    const babyGender = pick(payload.babyGender, GENDERS, '')
    const now = new Date()
    const inviteCode = await uniqueCode()

    const doc = {
      name,
      babyName,
      babyBirthday,
      babyGender,
      ownerOpenid: openid,
      members: [
        {
          openid,
          nickName: (user && user.nickName) || '家人',
          avatarUrl: (user && user.avatarUrl) || '',
          role: 'owner',
          joinedAt: now
        }
      ],
      inviteCode,
      inviteExpiresAt: new Date(now.getTime() + INVITE_TTL),
      createdAt: now,
      updatedAt: now
    }

    const added = await families.add({ data: doc })
    return ok(publicFamily(Object.assign({ _id: added._id }, doc), openid, true))
  },

  async get(openid) {
    const family = await findFamily(openid)
    return ok(family ? publicFamily(family, openid) : null)
  },

  // 重新生成邀请码（家庭成员都可邀请，便于双方父母协作）
  async invite(openid) {
    const family = await findFamily(openid)
    if (!family) return fail(404, '你还没有加入家庭')

    const code = await uniqueCode()
    const expiresAt = new Date(Date.now() + INVITE_TTL)
    await families.doc(family._id).update({
      data: { inviteCode: code, inviteExpiresAt: expiresAt, updatedAt: new Date() }
    })
    return ok({ code, expiresAt })
  },

  async join(openid, payload, user) {
    const code = sanitizeCode(payload.code)
    if (!/^[A-Z0-9]{6,8}$/.test(code)) return fail(400, '邀请码格式不正确')

    const matched = await families.where({ inviteCode: code }).limit(1).get()
    const family = matched.data[0]
    if (!family) return fail(404, '邀请码不存在或已更新')
    if (!family.inviteExpiresAt || new Date(family.inviteExpiresAt).getTime() < Date.now()) {
      return fail(410, '邀请码已过期，请让家人重新生成')
    }
    if (isMember(family, openid)) return ok(publicFamily(family, openid))

    const current = await findFamily(openid)
    if (current) return fail(409, '你已在一个家庭中，请先退出当前家庭')
    if ((family.members || []).length >= MAX_MEMBERS) return fail(409, '家庭人数已达上限')

    const member = {
      openid,
      nickName: (user && user.nickName) || '家人',
      avatarUrl: (user && user.avatarUrl) || '',
      role: 'member',
      joinedAt: new Date()
    }

    // 事务保证并发加入时不超出人数上限、不重复加入
    const transaction = await db.startTransaction()
    try {
      const snapshot = await transaction.collection('families').doc(family._id).get()
      const fresh = snapshot && snapshot.data ? snapshot.data : snapshot
      if (!fresh || !Array.isArray(fresh.members)) throw new Error('family missing')

      if (fresh.members.some((m) => m.openid === openid)) {
        await transaction.rollback()
        return ok(publicFamily(fresh, openid))
      }
      if (fresh.members.length >= MAX_MEMBERS) {
        await transaction.rollback()
        return fail(409, '家庭人数已达上限')
      }

      fresh.members.push(member)
      await transaction.collection('families').doc(family._id).update({
        data: { members: fresh.members, updatedAt: new Date() }
      })
      await transaction.commit()
      return ok(publicFamily(fresh, openid))
    } catch (err) {
      try {
        await transaction.rollback()
      } catch (e) {
        console.error('rollback failed', e)
      }
      throw err
    }
  },

  async update(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(404, '你还没有加入家庭')

    const data = { updatedAt: new Date() }

    if (payload.name !== undefined) {
      if (!isOwner(family, openid)) return fail(403, '只有创建者可以修改家庭名称')
      const name = cleanText(payload.name, 20)
      if (!name) return fail(400, '家庭名称不能为空')
      data.name = name
    }
    if (payload.babyName !== undefined) {
      const babyName = cleanText(payload.babyName, 12)
      if (!babyName) return fail(400, '宝宝昵称不能为空')
      data.babyName = babyName
    }
    if (payload.babyBirthday !== undefined) {
      const birthdayError = checkBirthday(payload.babyBirthday)
      if (birthdayError) return fail(400, birthdayError)
      data.babyBirthday = payload.babyBirthday
    }
    if (payload.babyGender !== undefined) {
      data.babyGender = pick(payload.babyGender, GENDERS, '')
    }

    await families.doc(family._id).update({ data })
    return ok(publicFamily(Object.assign({}, family, data), openid))
  },

  async removeMember(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(404, '你还没有加入家庭')
    if (!isOwner(family, openid)) return fail(403, '只有家庭创建者可以移除成员')

    const target = cleanText(payload.openid, 64)
    if (!target) return fail(400, '参数错误')
    if (target === openid) return fail(400, '不能移除自己')

    const members = (family.members || []).filter((m) => m.openid !== target)
    if (members.length === family.members.length) return fail(404, '成员不存在')

    await families.doc(family._id).update({ data: { members, updatedAt: new Date() } })
    return ok(publicFamily(Object.assign({}, family, { members }), openid))
  },

  async leave(openid) {
    const family = await findFamily(openid)
    if (!family) return ok({ left: true, dissolved: false })

    const others = (family.members || []).filter((m) => m.openid !== openid)

    if (isOwner(family, openid)) {
      if (others.length > 0) return fail(409, '家庭还有其他成员，请先在成员管理中移除')
      await families.doc(family._id).remove()
      // 分批清理家庭记录（单次删除有条数上限）
      for (let i = 0; i < 20; i++) {
        const res = await records.where({ familyId: family._id }).remove()
        if (!res.stats || !res.stats.removed) break
      }
      return ok({ left: true, dissolved: true })
    }

    await families.doc(family._id).update({
      data: { members: others, updatedAt: new Date() }
    })
    return ok({ left: true, dissolved: false })
  }
}

module.exports = handlers
