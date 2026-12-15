const app = getApp()
const api = require('../../utils/api')
const { dateKey, shortDate } = require('../../utils/date')

const DAY_OPTIONS = [
  { key: 7, label: '近 7 天' },
  { key: 14, label: '近 14 天' },
  { key: 30, label: '近 30 天' }
]

const METRICS = [
  { key: 'feedCount', label: '喂养次数' },
  { key: 'feedMl', label: '奶量 ml' },
  { key: 'diaperCount', label: '尿布次数' }
]

function gapText(minutes) {
  if (!minutes) return '--'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h) return `${h} 小时 ${m} 分`
  return `${m} 分钟`
}

Page({
  data: {
    loading: true,
    family: null,
    dayOptions: DAY_OPTIONS,
    days: 7,
    metrics: METRICS,
    metric: 'feedCount',
    totals: null,
    daily: [],
    bars: [],
    chartPeak: '',
    rangeText: '',
    feedSplit: { breast: 0, bottle: 0, breastPct: 0, bottlePct: 0 },
    gapText: '--',
    temp: { avg: 0, max: 0, min: 0, count: 0 },
    today: '',
    empty: false
  },

  onShow() {
    this.load()
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh())
  },

  load() {
    return app.ready().then(() => {
      const family = app.globalData.family
      this.setData({ family })

      if (!family) {
        this.setData({ loading: false, totals: null, daily: [], bars: [] })
        return null
      }

      this.setData({ loading: true })
      return api
        .call('stats', 'range', { days: this.data.days })
        .then((data) => {
          if (!data) {
            this.setData({ loading: false, empty: true })
            return
          }
          const breast = data.feedSplit.breast
          const bottle = data.feedSplit.bottle
          const formula = data.feedSplit.formula || 0
          const totalFeeds = breast + bottle + formula
          const pct = (value) => (totalFeeds ? Math.round((value / totalFeeds) * 100) : 0)
          const feedSplit = {
            breast,
            bottle,
            formula,
            breastPct: pct(breast),
            bottlePct: pct(bottle),
            formulaPct: pct(formula)
          }
          this.setData(
            {
              loading: false,
              empty: data.records === 0,
              totals: data.totals,
              daily: data.daily,
              feedSplit,
              gapText: gapText(data.totals.avgFeedGapMin),
              temp: {
                avg: data.totals.avgTemp || 0,
                max: data.totals.maxTemp || 0,
                min: data.totals.minTemp || 0,
                count: data.totals.tempCount || 0
              },
              rangeText: `${shortDate(data.from)} - ${shortDate(data.to)}`,
              today: dateKey(new Date())
            },
            () => this.buildBars()
          )
        })
        .catch((err) => {
          this.setData({ loading: false })
          api.toast(err)
        })
    })
  },

  onDays(e) {
    const days = Number(e.currentTarget.dataset.key)
    if (days === this.data.days) return
    this.setData({ days })
    this.load()
  },

  onMetric(e) {
    const metric = e.currentTarget.dataset.key
    if (metric === this.data.metric) return
    this.setData({ metric }, () => this.buildBars())
  },

  buildBars() {
    const { daily, metric, days } = this.data
    if (!daily.length) {
      this.setData({ bars: [], chartPeak: '' })
      return
    }

    const values = daily.map((d) => Number(d[metric]) || 0)
    let max = Math.max.apply(null, values)
    if (!max) max = 1

    const bars = daily.map((d, index) => {
      const value = values[index]
      const pct = value ? Math.max(8, Math.round((value / max) * 100)) : 2
      return {
        date: d.date,
        value,
        pct,
        zero: value === 0,
        today: d.date === dateKey(new Date()),
        showValue: days <= 7 && value > 0,
        showLabel: days <= 7 || index % 5 === 0 || index === daily.length - 1,
        dayLabel: shortDate(d.date)
      }
    })

    const unit = metric === 'feedMl' ? 'ml' : '次'
    this.setData({ bars, chartPeak: `峰值 ${max} ${unit}` })
  },

  openRecord() {
    wx.switchTab({ url: '/pages/record/record' })
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' })
  }
})
