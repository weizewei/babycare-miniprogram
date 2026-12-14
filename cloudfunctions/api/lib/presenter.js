const DEFAULT_NICKNAME = '新手爸妈'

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
    id: family._id,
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

module.exports = { publicUser, publicFamily, DEFAULT_NICKNAME }
