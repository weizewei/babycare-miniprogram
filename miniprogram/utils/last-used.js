// 记住每类记录上一次填写的参数，下次默认沿用，减少重复调整
const KEY = 'lastRecord'

function all() {
  const data = wx.getStorageSync(KEY)
  return data && typeof data === 'object' ? data : {}
}

function get(type) {
  return all()[type] || null
}

function save(record) {
  if (!record || !record.type) return
  const data = all()
  if (record.type === 'feed') {
    data.feed = {
      feedType: record.feedType,
      side: record.side,
      duration: record.duration,
      amount: record.amount
    }
  } else if (record.type === 'diaper') {
    data.diaper = { diaperType: record.diaperType, poopColor: record.poopColor }
  } else if (record.type === 'temp') {
    data.temp = { temperature: record.temperature, tempMethod: record.tempMethod }
  }
  wx.setStorageSync(KEY, data)
}

module.exports = { get, save }
