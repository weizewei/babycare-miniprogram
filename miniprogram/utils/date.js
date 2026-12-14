const pad = (n) => (n < 10 ? '0' + n : String(n))

function toDate(value) {
  if (value instanceof Date) return value
  if (typeof value === 'number') return new Date(value)
  if (typeof value === 'string') {
    // 兼容 iOS 对 'YYYY-MM-DD HH:mm' 的解析
    return new Date(value.indexOf('T') > -1 ? value : value.replace(/-/g, '/'))
  }
  return new Date()
}

// 本地时区的 YYYY-MM-DD
function dateKey(value) {
  const d = toDate(value)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseKey(key) {
  const parts = String(key).split('-').map(Number)
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function shiftDay(key, offset) {
  const d = parseKey(key)
  d.setDate(d.getDate() + offset)
  return dateKey(d)
}

function formatTime(value) {
  const d = toDate(value)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatDateTime(value) {
  return `${dateKey(value)} ${formatTime(value)}`
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function shortDate(key) {
  const d = parseKey(key)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function dayLabel(key) {
  const today = dateKey(new Date())
  if (key === today) return '今天'
  if (key === shiftDay(today, -1)) return '昨天'
  if (key === shiftDay(today, -2)) return '前天'
  const d = parseKey(key)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`
}

function weekday(key) {
  return WEEKDAYS[parseKey(key).getDay()]
}

function ageInfo(birthdayKey) {
  if (!birthdayKey || !/^\d{4}-\d{2}-\d{2}$/.test(birthdayKey)) {
    return { days: 0, label: '' }
  }
  const birth = parseKey(birthdayKey)
  const today = parseKey(dateKey(new Date()))
  const days = Math.max(0, Math.round((today - birth) / 86400000))
  if (days === 0) return { days, label: '今天出生' }
  if (days <= 90) return { days, label: `出生 ${days} 天` }
  const months = Math.floor(days / 30.44)
  if (months < 24) return { days, label: `${months} 个月` }
  return { days, label: `${Math.floor(months / 12)} 岁 ${months % 12} 个月` }
}

function greeting() {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 9) return '早上好'
  if (h < 12) return '上午好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

function sinceText(value) {
  const diff = Date.now() - toDate(value).getTime()
  if (diff < 0) return '刚刚'
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

module.exports = {
  pad,
  toDate,
  dateKey,
  parseKey,
  shiftDay,
  formatTime,
  formatDateTime,
  shortDate,
  dayLabel,
  weekday,
  ageInfo,
  greeting,
  sinceText
}
