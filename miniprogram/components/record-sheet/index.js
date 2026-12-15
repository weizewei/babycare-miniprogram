const api = require('../../utils/api')
const lastUsed = require('../../utils/last-used')
const { RECORD_TYPES, FEED_TYPES, SIDES, DIAPER_TYPES, POOP_COLORS, TEMP_METHODS } = require('../../utils/constants')
const { dateKey, formatTime, toDate } = require('../../utils/date')

Component({
  properties: {
    visible: { type: Boolean, value: false },
    // 打开时默认选中的记录类型
    type: { type: String, value: 'feed' },
    // 尿布类型的预选子类型（快捷记录用）
    preset: { type: String, value: '' },
    // 记录归属日期，默认今天
    date: { type: String, value: '' }
  },

  data: {
    types: RECORD_TYPES,
    feedTypes: FEED_TYPES,
    sides: SIDES,
    diaperTypes: DIAPER_TYPES,
    poopColors: POOP_COLORS,
    tempMethods: TEMP_METHODS,
    activeType: 'feed',
    feedType: 'breast',
    side: 'both',
    duration: 15,
    amount: 90,
    diaperType: 'pee',
    poopColor: 'yellow',
    temperature: '36.8',
    tempMethod: 'axillary',
    note: '',
    dateValue: '',
    timeValue: '',
    dateLabel: '',
    today: '',
    submitting: false
  },

  observers: {
    visible(value) {
      if (value) this.reset()
    }
  },

  methods: {
    noop() {},

    // 同类记录沿用上次填写的参数
    defaultsFor(type) {
      const last = lastUsed.get(type) || {}
      if (type === 'feed') {
        return {
          feedType: FEED_TYPES.some((t) => t.key === last.feedType) ? last.feedType : 'breast',
          side: SIDES.some((t) => t.key === last.side) ? last.side : 'both',
          duration: Number(last.duration) > 0 ? Number(last.duration) : 15,
          amount: Number(last.amount) > 0 ? Number(last.amount) : 90
        }
      }
      if (type === 'diaper') {
        return {
          diaperType: DIAPER_TYPES.some((t) => t.key === last.diaperType) ? last.diaperType : 'pee',
          poopColor: POOP_COLORS.some((t) => t.key === last.poopColor) ? last.poopColor : 'yellow'
        }
      }
      const temperature = Number(last.temperature)
      return {
        temperature: temperature >= 34 && temperature <= 43 ? temperature.toFixed(1) : '36.8',
        tempMethod: TEMP_METHODS.some((t) => t.key === last.tempMethod) ? last.tempMethod : 'axillary'
      }
    },

    reset() {
      const now = new Date()
      const target = this.properties.date || dateKey(now)
      const type = RECORD_TYPES.some((t) => t.key === this.properties.type) ? this.properties.type : 'feed'
      const preset = DIAPER_TYPES.some((t) => t.key === this.properties.preset) ? this.properties.preset : ''
      const defaults = this.defaultsFor(type)
      if (preset) defaults.diaperType = preset
      this.setData(
        Object.assign(defaults, {
          activeType: type,
          note: '',
          dateValue: target,
          timeValue: formatTime(now),
          dateLabel: this.labelFor(target),
          today: dateKey(now),
          submitting: false
        })
      )
    },

    labelFor(key) {
      const today = dateKey(new Date())
      if (key === today) return '今天'
      const d = toDate(key)
      return `${d.getMonth() + 1}月${d.getDate()}日`
    },

    onClose() {
      this.triggerEvent('close')
    },

    onTypeTap(e) {
      const type = e.currentTarget.dataset.key
      if (type === this.data.activeType) return
      this.setData(Object.assign({ activeType: type }, this.defaultsFor(type)))
    },

    onPick(e) {
      const field = e.currentTarget.dataset.field
      const value = e.currentTarget.dataset.value
      this.setData({ [field]: value })
    },

    onStep(e) {
      const field = e.currentTarget.dataset.field
      const step = Number(e.currentTarget.dataset.step)
      if (field === 'temperature') {
        const next = Math.min(43, Math.max(34, Number(this.data.temperature) + step))
        this.setData({ temperature: next.toFixed(1) })
        return
      }
      const max = field === 'duration' ? 120 : 500
      const next = Math.min(max, Math.max(0, Number(this.data[field]) + step))
      this.setData({ [field]: next })
    },

    onNote(e) {
      this.setData({ note: e.detail.value })
    },

    onDate(e) {
      const value = e.detail.value
      this.setData({ dateValue: value, dateLabel: this.labelFor(value) })
    },

    onTime(e) {
      this.setData({ timeValue: e.detail.value })
    },

    buildPayload() {
      const d = this.data
      const recordedAt = toDate(`${d.dateValue} ${d.timeValue}`).getTime()
      if (!isFinite(recordedAt)) return { error: '时间格式不正确' }
      if (recordedAt > Date.now() + 60000) return { error: '记录时间不能晚于现在' }
      if (recordedAt < Date.now() - 30 * 86400000) return { error: '只能补录 30 天内的记录' }

      const payload = {
        type: d.activeType,
        recordedAt,
        note: d.note.trim()
      }

      if (d.activeType === 'feed') {
        payload.feedType = d.feedType
        if (d.feedType === 'breast') {
          payload.side = d.side
          payload.duration = d.duration
          if (!d.duration) return { error: '请填写亲喂时长' }
        } else {
          payload.amount = d.amount
          if (!d.amount) return { error: '请填写奶量' }
        }
      } else if (d.activeType === 'diaper') {
        payload.diaperType = d.diaperType
        if (d.diaperType !== 'pee') payload.poopColor = d.poopColor
      } else {
        const temperature = Number(d.temperature)
        if (!isFinite(temperature) || temperature < 34 || temperature > 43) {
          return { error: '体温应在 34.0 ~ 43.0℃ 之间' }
        }
        payload.temperature = temperature
        payload.tempMethod = d.tempMethod
      }

      return { value: payload }
    },

    onSave() {
      if (this.data.submitting) return
      const built = this.buildPayload()
      if (built.error) {
        wx.showToast({ title: built.error, icon: 'none' })
        return
      }

      this.setData({ submitting: true })
      api
        .call('record', 'add', built.value, { loading: true, loadingText: '保存中' })
        .then((res) => {
          lastUsed.save(built.value)
          this.setData({ submitting: false })
          wx.showToast({ title: '已记录', icon: 'success' })
          this.triggerEvent('saved', res.record || {})
          this.onClose()
        })
        .catch((err) => {
          this.setData({ submitting: false })
          api.toast(err)
        })
    }
  }
})
