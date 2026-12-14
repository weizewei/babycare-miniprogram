const { families, _ } = require('./db')

async function findFamily(openid) {
  const res = await families.where({ members: _.elemMatch({ openid }) }).limit(1).get()
  return res.data[0] || null
}

function isOwner(family, openid) {
  return !!family && family.ownerOpenid === openid
}

function isMember(family, openid) {
  return !!family && (family.members || []).some((m) => m.openid === openid)
}

module.exports = { findFamily, isOwner, isMember }
