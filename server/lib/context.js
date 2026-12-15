const { query } = require('./db')
const { FAMILY_COLUMNS, MEMBER_COLUMNS } = require('./presenter')

// 一个用户同一时间只属于一个家庭（family_members.openid 唯一索引兜底）
async function findFamily(openid) {
  const rows = await query(
    `SELECT ${FAMILY_COLUMNS}
       FROM family_members m
       JOIN families f ON f.id = m.family_id
      WHERE m.openid = ?
      LIMIT 1`,
    [openid]
  )
  const family = rows[0]
  if (!family) return null
  family.members = await query(
    `SELECT ${MEMBER_COLUMNS} FROM family_members WHERE family_id = ? ORDER BY joined_at ASC`,
    [family.id]
  )
  return family
}

function isOwner(family, openid) {
  return !!family && family.ownerOpenid === openid
}

function isMember(family, openid) {
  return !!family && (family.members || []).some((m) => m.openid === openid)
}

module.exports = { findFamily, isOwner, isMember }
