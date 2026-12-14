const app = getApp()
const api = require('../../utils/api')
const { dateKey, dayLabel, weekday, shiftDay, formatTime } = require('../../utils/date')
const { RECORD_TYPES } = require('../../utils/constants')

Page({
  data: {
    loading: true,
    family: null,
    dateValue: '',
    maxDate: '',
    label: '',
    week: '',
    isToday: true,
    filter: '',
    all: [],
    records: [],
    typeFilters: [],
    total: 0,
    myOpenid: '',
    sheetVisible: false,
    sheetType: 'feed'
  },

  onLoad() {
    const today = dateKey(new Date())
    this.setData({ dateValue: today, maxDate: today })
    this.updateDateLabel(today)
  },

  onShow() {
    this.load()
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh())
  },

  updateDateLabel(key) {
    this.setData({
      label: dayLabel(key),
      week: weekday(key),
      isToday: key === dateKey(new Date())
    })
  },

  load() {
    return app.ready().then(() => {
      const family = app.globalData.family
      const self = family ? (family.members || []).filter((m) => m.isSelf)[0] : null
      this.setData({ family, myOpenid: self ? self.openid : '' })

      if (!family) {
        this.setData({ loading: false, all: [], records: [], total: 0 })
        return null
      }

      this.setData({ loading: true })
      return api
        .call('record', 'list', { dateKey: this.data.dateValue, limit: 100 })
        .then((res) => {
          const all = (res.records || []).map((record) =>
            Object.assign({}, record, {
              view: api.describeRecord(record),
              time: formatTime(record.recordedAt)
            })
          )
          const counts = { feed: 0, diaper: 0, temp: 0 }
          all.forEach((r) => {
            counts[r.type] += 1
          })
          const typeFilters = RECORD_TYPES.map((t) => Object.assign({}, t, { count: counts[t.key] || 0 }))
          this.setData({ loading: false, all, typeFilters, total: all.length })
          this.applyFilter()
        })
        .catch((err) => {
          this.setData({ loading: false })
          api.toast(err)
        })
    })
  },

  applyFilter() {
    const filter = this.data.filter
    const records = filter ? this.data.all.filter((r) => r.type === filter) : this.data.all
    this.setData({ records })
  },

  onFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key })
    this.applyFilter()
  },

  prevDay() {
    const key = shiftDay(this.data.dateValue, -1)
    this.setData({ dateValue: key })
    this.updateDateLabel(key)
    this.load()
  },

  nextDay() {
    if (this.data.isToday) return
    const key = shiftDay(this.data.dateValue, 1)
    this.setData({ dateValue: key })
    this.updateDateLabel(key)
    this.load()
  },

  onDate(e) {
    const key = e.detail.value
    this.setData({ dateValue: key })
    this.updateDateLabel(key)
    this.load()
  },

  openSheet() {
    this.setData({
      sheetVisible: true,
      sheetType: this.data.filter || 'feed'
    })
  },

  closeSheet() {
    this.setData({ sheetVisible: false })
  },

  onSaved() {
    this.setData({ sheetVisible: false })
    this.load()
  },

  onLongPress(e) {
    const id = e.currentTarget.dataset.id
    const record = this.data.all.filter((r) => r._id === id)[0]
    if (!record) return

    const canDelete = record.createdBy === this.data.myOpenid || (this.data.family && this.data.family.isOwner)
    if (!canDelete) {
      wx.showToast({ title: '只能删除自己创建的记录', icon: 'none' })
      return
    }

    wx.showActionSheet({
      itemList: ['删除这条记录'],
      itemColor: '#e06c5a',
      success: (res) => {
        if (res.tapIndex === 0) this.confirmDelete(id)
      }
    })
  },

  confirmDelete(id) {
    wx.showModal({
      title: '删除记录',
      content: '删除后无法恢复，确定要删除吗？',
      confirmText: '删除',
      confirmColor: '#e06c5a',
      success: (res) => {
        if (!res.confirm) return
        api
          .call('record', 'remove', { id }, { loading: true, loadingText: '删除中' })
          .then(() => {
            wx.showToast({ title: '已删除', icon: 'success' })
            this.load()
          })
          .catch((err) => api.toast(err))
      }
    })
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' })
  }
})
