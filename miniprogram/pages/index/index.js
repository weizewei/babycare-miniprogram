const app = getApp()
const api = require('../../utils/api')
const { dateKey, ageInfo, greeting, sinceText, formatTime, weekday } = require('../../utils/date')

function todayLabel() {
  const key = dateKey(new Date())
  const parts = key.split('-')
  return `${Number(parts[1])}月${Number(parts[2])}日 · ${weekday(key)}`
}

Page({
  data: {
    loading: true,
    error: '',
    greeting: '',
    family: null,
    user: null,
    ageLabel: '',
    summary: null,
    timeline: [],
    sinceFeed: '',
    today: '',
    todayLabel: '',
    sheetVisible: false,
    sheetType: 'feed',
    sheetPreset: '',
    undoVisible: false,
    undoId: '',
    undoText: ''
  },

  onLoad() {
    this.setData({ greeting: greeting(), today: dateKey(new Date()), todayLabel: todayLabel() })
  },

  onShow() {
    this.setData({ greeting: greeting(), today: dateKey(new Date()), todayLabel: todayLabel() })
    this.load()
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh())
  },

  load() {
    return app.ready().then(() => {
      const family = app.globalData.family
      const user = app.globalData.user
      this.setData({ family, user, error: app.globalData.error || '' })

      if (!family) {
        this.setData({ loading: false, summary: null, timeline: [] })
        return null
      }

      const key = dateKey(new Date())
      this.setData({ loading: true })

      return Promise.all([
        api.call('stats', 'summary', { dateKey: key }),
        api.call('record', 'list', { dateKey: key, limit: 30 })
      ])
        .then(([stats, list]) => {
          const summary = stats.summary
          const timeline = (list.records || []).map((record) =>
            Object.assign({}, record, {
              view: api.describeRecord(record),
              time: formatTime(record.recordedAt)
            })
          )
          this.setData({
            loading: false,
            summary,
            timeline,
            today: key,
            ageLabel: ageInfo(family.babyBirthday).label,
            sinceFeed: summary && summary.lastFeedAt ? sinceText(summary.lastFeedAt) : ''
          })
        })
        .catch((err) => {
          this.setData({ loading: false, error: err.message })
        })
    })
  },

  // 打开弹层：带入上次填写的参数，时间始终为当前
  openSheet(e) {
    const { type, preset } = e.currentTarget.dataset
    this.setData({
      sheetVisible: true,
      sheetType: type || 'feed',
      sheetPreset: preset || ''
    })
  },

  // 4 秒内可撤销，避免误记
  showUndo(id, title) {
    if (this.undoTimer) clearTimeout(this.undoTimer)
    this.setData({ undoVisible: true, undoId: id || '', undoText: `${title}已记录` })
    this.undoTimer = setTimeout(() => {
      this.setData({ undoVisible: false, undoId: '' })
    }, 4000)
  },

  undo() {
    const id = this.data.undoId
    if (!id) return
    if (this.undoTimer) clearTimeout(this.undoTimer)
    this.setData({ undoVisible: false, undoId: '' })
    api
      .call('record', 'remove', { id }, { loading: true, loadingText: '撤销中' })
      .then(() => {
        wx.showToast({ title: '已撤销', icon: 'success' })
        this.load()
      })
      .catch((err) => api.toast(err))
  },

  closeSheet() {
    this.setData({ sheetVisible: false })
  },

  onSaved(e) {
    const record = (e && e.detail) || null
    this.setData({ sheetVisible: false })
    this.load()
    if (record && record._id) this.showUndo(record._id, api.describeRecord(record).title)
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' })
  },

  goRecord() {
    wx.switchTab({ url: '/pages/record/record' })
  }
})
