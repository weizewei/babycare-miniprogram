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
    sheetPreset: ''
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

  openSheet(e) {
    const { type, preset } = e.currentTarget.dataset
    this.setData({
      sheetVisible: true,
      sheetType: type || 'feed',
      sheetPreset: preset || ''
    })
  },

  closeSheet() {
    this.setData({ sheetVisible: false })
  },

  onSaved() {
    this.setData({ sheetVisible: false })
    this.load()
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' })
  },

  goRecord() {
    wx.switchTab({ url: '/pages/record/record' })
  }
})
