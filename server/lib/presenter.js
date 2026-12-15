const DEFAULT_NICKNAME = '新手爸妈'

const FAMILY_COLUMNS = [
  'f.id',
  'f.name',
  'f.baby_name AS babyName',
  'f.baby_birthday AS babyBirthday',
  'f.baby_gender AS babyGender',
  'f.owner_openid AS ownerOpenid',
  'f.invite_code AS inviteCode',
  'f.invite_expires_at AS inviteExpiresAt',
  'f.created_at AS createdAt'
].join(', ')

const MEMBER_COLUMNS = [
  'openid',
  'nick_name AS nickName',
  'avatar_url AS avatarUrl',
  'role',
  'joined_at AS joinedAt'
].join(', ')

const RECORD_COLUMNS = [
  'id',
  'type',
  'feed_type AS feedType',
  'side',
  'amount',
  'duration',
  'diaper_type AS diaperType',
  'poop_color AS poopColor',
  'temperature',
  'temp_method AS tempMethod',
  'note',
  'recorded_at AS recordedAt',
  'date_key AS dateKey',
  'created_by AS createdBy',
  'created_by_name AS createdByName',
  'created_at AS createdAt'
].join(', ')

function publicUser(user) {
  return {
    nickName: user.nickName || DEFAULT_NICKNAME,
    avatarUrl: user.avatarUrl || '',
    createdAt: user.createdAt
  }
}

// 只向客户端暴露必要字段；邀请码仅本人为创建者或明确请求时返回
function publicFamily(family, openid, withCode = false) {
  const owner = family.ownerOpenid === openid
  return {
    id: String(family.id),
    name: family.name,
    babyName: family.babyName || '',
    babyBirthday: family.babyBirthday || '',
    babyGender: family.babyGender || '',
    ownerOpenid: family.ownerOpenid,
    isOwner: owner,
    members: (family.members || []).map((m) => ({
      openid: m.openid,
      nickName: m.nickName || DEFAULT_NICKNAME,
      avatarUrl: m.avatarUrl || '',
      role: m.role || 'member',
      joinedAt: m.joinedAt,
      isSelf: m.openid === openid
    })),
    inviteCode: withCode || owner ? family.inviteCode || '' : '',
    inviteExpiresAt: family.inviteExpiresAt || null
  }
}

// 数据库行 → 前端使用的记录结构（保持 _id 字段名，前端无需改动）
function shapeRecord(row) {
  return {
    _id: String(row.id),
    type: row.type,
    feedType: row.feedType || '',
    side: row.side || '',
    amount: Number(row.amount) || 0,
    duration: Number(row.duration) || 0,
    diaperType: row.diaperType || '',
    poopColor: row.poopColor || '',
    temperature: Number(row.temperature) || 0,
    tempMethod: row.tempMethod || '',
    note: row.note || '',
    recordedAt: row.recordedAt,
    dateKey: row.dateKey,
    createdBy: row.createdBy,
    createdByName: row.createdByName || '',
    createdAt: row.createdAt
  }
}

module.exports = {
  publicUser,
  publicFamily,
  shapeRecord,
  DEFAULT_NICKNAME,
  FAMILY_COLUMNS,
  MEMBER_COLUMNS,
  RECORD_COLUMNS
}
