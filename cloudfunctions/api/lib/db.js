const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

module.exports = {
  cloud,
  db,
  _,
  users: db.collection('users'),
  families: db.collection('families'),
  records: db.collection('records')
}
