const { labelOf, typeMeta, SIDES, POOP_COLORS, TEMP_METHODS } = require('./constants')
const { formatTime } = require('./date')

// 调用云函数：统一错误处理、可选 loading
// 所有请求都走同一个云函数 api，通过 scope 路由到后端模块
function call(scope, action, data = {}, options = {}) {
  const { loading = false, loadingText = '处理中' } = options
  if (!wx.cloud) {
    return Promise.reject(new Error('当前微信版本不支持云开发'))
  }
  if (loading) wx.showLoading({ title: loadingText, mask: true })
  return wx.cloud
    .callFunction({
      name: 'api',
      data: Object.assign({}, data, { scope, action })
    })
    .then(
      (res) => {
        if (loading) wx.hideLoading()
        const result = (res && res.result) || {}
        if (result.code !== 0) {
          const err = new Error(result.message || '操作失败')
          err.code = result.code
          throw err
        }
        return result.data
      },
      (err) => {
        if (loading) wx.hideLoading()
        console.error('[cloud]', scope, action, err)
        const e = new Error('网络开小差了，请稍后再试')
        e.code = -1
        throw e
      }
    )
}

function toast(err, fallback = '操作失败') {
  wx.showToast({ title: (err && err.message) || fallback, icon: 'none', duration: 2200 })
}

// 单条记录的展示信息
function describeRecord(record) {
  const meta = typeMeta(record.type)
  const result = { icon: meta.icon, color: meta.color, bg: meta.bg, title: '', detail: '' }

  if (record.type === 'feed') {
    const parts = []
    if (record.feedType === 'breast') {
      result.title = '亲喂'
      if (record.side) parts.push(labelOf(SIDES, record.side))
      if (record.duration > 0) parts.push(`${record.duration} 分钟`)
    } else {
      result.title = '瓶喂'
      if (record.amount > 0) parts.push(`${record.amount} ml`)
    }
    result.detail = parts.join(' · ')
  } else if (record.type === 'diaper') {
    const map = { pee: '小便', poop: '大便', mixed: '混合' }
    result.title = map[record.diaperType] || '尿布'
    result.icon = record.diaperType === 'pee' ? '💧' : '💩'
    if (record.poopColor) {
      result.detail = `${labelOf(POOP_COLORS, record.poopColor)}便`
    }
  } else if (record.type === 'temp') {
    result.title = `${Number(record.temperature).toFixed(1)}℃`
    result.detail = labelOf(TEMP_METHODS, record.tempMethod)
    if (record.temperature >= 37.5) result.detail += ' · 偏高'
  }

  if (record.note) {
    result.detail = result.detail ? `${result.detail} · ${record.note}` : record.note
  }
  return result
}

function recordTime(record) {
  return formatTime(record.recordedAt)
}

module.exports = { call, toast, describeRecord, recordTime }
