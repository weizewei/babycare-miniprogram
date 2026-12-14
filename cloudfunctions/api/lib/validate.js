const CN_OFFSET = 8 * 3600 * 1000

// 去除控制字符、首尾空格，并限制长度
function cleanText(value, maxLen = 100) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen)
}

function pick(value, allowed, fallback = '') {
  return allowed.indexOf(value) > -1 ? value : fallback
}

function clampNumber(value, min, max, fallback = 0) {
  const num = Number(value)
  if (!isFinite(num)) return fallback
  return Math.min(max, Math.max(min, num))
}

function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

// 以北京时间计算记录归属日期，避免云函数 UTC 时区导致跨天错误
function dateKeyOf(ts) {
  return new Date(Number(ts) + CN_OFFSET).toISOString().slice(0, 10)
}

function todayKey() {
  return dateKeyOf(Date.now())
}

module.exports = {
  cleanText,
  pick,
  clampNumber,
  isDateKey,
  dateKeyOf,
  todayKey
}
