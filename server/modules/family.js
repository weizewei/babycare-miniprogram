const { query, withTransaction } = require('../lib/db')
const { ok, fail } = require('../lib/response')
const { cleanText, pick, isDateKey } = require('../lib/validate')
const { findFamily, isOwner } = require('../lib/context')
const { publicFamily, FAMILY_COLUMNS, MEMBER_COLUMNS } = require('../lib/presenter')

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
    const rows = await query('SELECT id FROM families WHERE invite_code = ? LIMIT 1', [code])
    if (!rows.length) return code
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
    const nickName = (user && user.nickName) || '家人'
    const avatarUrl = (user && user.avatarUrl) || ''
    const now = new Date()
    const inviteExpiresAt = new Date(now.getTime() + INVITE_TTL)

    return withTransaction(async (conn) => {
      // 锁住当前用户的成员行，避免并发重复建家
      const [mine] = await conn.query('SELECT family_id FROM family_members WHERE openid = ? FOR UPDATE', [
        openid
      ])
      if (mine.length) return fail(409, '你已加入一个家庭，请先退出')

      let familyId = 0
      let inviteCode = ''
      for (let i = 0; i < 5 && !familyId; i++) {
        const code = generateCode()
        try {
          const [res] = await conn.query(
            `INSERT INTO families
               (name, baby_name, baby_birthday, baby_gender, owner_openid, invite_code, invite_expires_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [name, babyName, babyBirthday, babyGender, openid, code, inviteExpiresAt, now, now]
          )
          familyId = res.insertId
          inviteCode = code
        } catch (err) {
          if (err && err.code === 'ER_DUP_ENTRY') continue
          throw err
        }
      }
      if (!familyId) throw new Error('invite code generation failed')

      await conn.query(
        'INSERT INTO family_members (family_id, openid, nick_name, avatar_url, role, joined_at) VALUES (?, ?, ?, ?, ?, ?)',
        [familyId, openid, nickName, avatarUrl, 'owner', now]
      )

      return ok(
        publicFamily(
          {
            id: familyId,
            name,
            babyName,
            babyBirthday,
            babyGender,
            ownerOpenid: openid,
            inviteCode,
            inviteExpiresAt,
            members: [{ openid, nickName, avatarUrl, role: 'owner', joinedAt: now }]
          },
          openid,
          true
        )
      )
    })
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
    await query('UPDATE families SET invite_code = ?, invite_expires_at = ?, updated_at = ? WHERE id = ?', [
      code,
      expiresAt,
      new Date(),
      family.id
    ])
    return ok({ code, expiresAt })
  },

  async join(openid, payload, user) {
    const code = sanitizeCode(payload.code)
    if (!/^[A-Z0-9]{6,8}$/.test(code)) return fail(400, '邀请码格式不正确')

    return withTransaction(async (conn) => {
      // 锁定家庭行，保证并发加入时不超出人数上限
      const [rows] = await conn.query(
        `SELECT ${FAMILY_COLUMNS} FROM families f WHERE f.invite_code = ? LIMIT 1 FOR UPDATE`,
        [code]
      )
      const family = rows[0]
      if (!family) return fail(404, '邀请码不存在或已更新')
      if (!family.inviteExpiresAt || new Date(family.inviteExpiresAt).getTime() < Date.now()) {
        return fail(410, '邀请码已过期，请让家人重新生成')
      }

      const [members] = await conn.query(
        `SELECT ${MEMBER_COLUMNS} FROM family_members WHERE family_id = ? ORDER BY joined_at ASC`,
        [family.id]
      )
      family.members = members
      if (members.some((m) => m.openid === openid)) return ok(publicFamily(family, openid))

      const [mine] = await conn.query('SELECT family_id FROM family_members WHERE openid = ? LIMIT 1', [
        openid
      ])
      if (mine.length) return fail(409, '你已在一个家庭中，请先退出当前家庭')
      if (members.length >= MAX_MEMBERS) return fail(409, '家庭人数已达上限')

      const member = {
        openid,
        nickName: (user && user.nickName) || '家人',
        avatarUrl: (user && user.avatarUrl) || '',
        role: 'member',
        joinedAt: new Date()
      }

      try {
        await conn.query(
          'INSERT INTO family_members (family_id, openid, nick_name, avatar_url, role, joined_at) VALUES (?, ?, ?, ?, ?, ?)',
          [family.id, openid, member.nickName, member.avatarUrl, member.role, member.joinedAt]
        )
      } catch (err) {
        if (err && err.code === 'ER_DUP_ENTRY') return ok(publicFamily(family, openid))
        throw err
      }

      family.members.push(member)
      return ok(publicFamily(family, openid))
    })
  },

  async update(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(404, '你还没有加入家庭')

    const sets = []
    const params = []
    const changes = {}

    if (payload.name !== undefined) {
      if (!isOwner(family, openid)) return fail(403, '只有创建者可以修改家庭名称')
      const name = cleanText(payload.name, 20)
      if (!name) return fail(400, '家庭名称不能为空')
      sets.push('name = ?')
      params.push(name)
      changes.name = name
    }
    if (payload.babyName !== undefined) {
      const babyName = cleanText(payload.babyName, 12)
      if (!babyName) return fail(400, '宝宝昵称不能为空')
      sets.push('baby_name = ?')
      params.push(babyName)
      changes.babyName = babyName
    }
    if (payload.babyBirthday !== undefined) {
      const birthdayError = checkBirthday(payload.babyBirthday)
      if (birthdayError) return fail(400, birthdayError)
      sets.push('baby_birthday = ?')
      params.push(payload.babyBirthday)
      changes.babyBirthday = payload.babyBirthday
    }
    if (payload.babyGender !== undefined) {
      const babyGender = pick(payload.babyGender, GENDERS, '')
      sets.push('baby_gender = ?')
      params.push(babyGender)
      changes.babyGender = babyGender
    }

    if (!sets.length) return ok(publicFamily(family, openid))

    sets.push('updated_at = ?')
    params.push(new Date(), family.id)
    await query(`UPDATE families SET ${sets.join(', ')} WHERE id = ?`, params)

    return ok(publicFamily(Object.assign({}, family, changes), openid))
  },

  async removeMember(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(404, '你还没有加入家庭')
    if (!isOwner(family, openid)) return fail(403, '只有家庭创建者可以移除成员')

    const target = cleanText(payload.openid, 64)
    if (!target) return fail(400, '参数错误')
    if (target === openid) return fail(400, '不能移除自己')

    const res = await query('DELETE FROM family_members WHERE family_id = ? AND openid = ?', [
      family.id,
      target
    ])
    if (!res.affectedRows) return fail(404, '成员不存在')

    return ok(
      publicFamily(
        Object.assign({}, family, {
          members: family.members.filter((m) => m.openid !== target)
        }),
        openid
      )
    )
  },

  async leave(openid) {
    const family = await findFamily(openid)
    if (!family) return ok({ left: true, dissolved: false })

    const others = family.members.filter((m) => m.openid !== openid)

    if (isOwner(family, openid)) {
      if (others.length > 0) return fail(409, '家庭还有其他成员，请先在成员管理中移除')
      // 外键 ON DELETE CASCADE 会一并删除成员与记录
      await query('DELETE FROM families WHERE id = ?', [family.id])
      return ok({ left: true, dissolved: true })
    }

    await query('DELETE FROM family_members WHERE family_id = ? AND openid = ?', [family.id, openid])
    return ok({ left: true, dissolved: false })
  }
}

module.exports = handlers
