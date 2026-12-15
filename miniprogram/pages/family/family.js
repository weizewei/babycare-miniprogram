const app = getApp()
const api = require('../../utils/api')
const { dateKey, ageInfo, shortDate, pad } = require('../../utils/date')

const GENDER_TEXT = { boy: '男宝', girl: '女宝' }

function expiryText(value) {
  if (!value) return ''
  const d = new Date(value)
  if (d.getTime() < Date.now()) return '邀请码已过期，请重新生成'
  return `有效期至 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    loading: true,
    family: null,
    members: [],
    ageLabel: '',
    genderText: '',
    mode: 'create',
    maxDate: '',
    // 创建表单
    name: '',
    babyName: '',
    babyBirthday: '',
    babyGender: 'boy',
    // 加入表单
    code: '',
    submitting: false,
    // 编辑
    editing: false,
    editName: '',
    editBabyName: '',
    editBabyBirthday: '',
    editBabyGender: 'boy',
    // 邀请
    inviteCode: '',
    inviteText: '',
    inviting: false,
    // 退出 / 解散
    leaveLabel: '退出家庭',
    leaveHint: '',
    canLeave: true
  },

  onLoad(options) {
    const today = dateKey(new Date())
    this.setData({ maxDate: today, babyBirthday: today, editBabyBirthday: today })

    // 从分享卡片进入：预填邀请码，加载完成后自动加入
    const raw = (options && options.code) || ''
    const code = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (code) {
      this.pendingCode = code
      this.setData({ mode: 'join', code })
    }
  },

  onShow() {
    this.load()
  },

  load() {
    return app
      .ready()
      .then(() => app.refresh().catch(() => null))
      .then(() => {
        const family = app.globalData.family
        if (!family) {
          this.setData({
            loading: false,
            family: null,
            members: [],
            inviteCode: '',
            inviteText: '',
            leaveLabel: '退出家庭',
            leaveHint: '',
            canLeave: true
          })
          this.joinPending()
          return
        }
        const members = (family.members || []).map((m) =>
          Object.assign({}, m, {
            initial: (m.nickName || '家').slice(0, 1),
            joinedLabel: m.joinedAt ? shortDate(dateKey(m.joinedAt)) : ''
          })
        )
        const isOwner = family.isOwner
        const alone = members.length <= 1
        this.setData({
          loading: false,
          family,
          members,
          ageLabel: ageInfo(family.babyBirthday).label,
          genderText: GENDER_TEXT[family.babyGender] || '未设置',
          inviteCode: family.inviteCode || '',
          inviteText: expiryText(family.inviteExpiresAt),
          leaveLabel: isOwner ? '解散家庭' : '退出家庭',
          leaveHint: isOwner
            ? alone
              ? '解散后家庭内所有记录将被永久删除。'
              : '家庭还有其他成员，请先移除成员后才能解散。'
            : '退出后将无法查看该家庭的记录，可通过邀请码再次加入。',
          canLeave: !isOwner || alone,
          editName: family.name,
          editBabyName: family.babyName,
          editBabyBirthday: family.babyBirthday || this.data.maxDate,
          editBabyGender: family.babyGender || 'boy'
        })
      })
  },

  switchMode(e) {
    this.setData({ mode: e.currentTarget.dataset.mode })
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [field]: e.detail.value })
  },

  onCodeInput(e) {
    this.setData({ code: (e.detail.value || '').toUpperCase() })
  },

  onPick(e) {
    const field = e.currentTarget.dataset.field
    const value = e.currentTarget.dataset.value
    this.setData({ [field]: value })
  },

  onBirthday(e) {
    this.setData({ babyBirthday: e.detail.value })
  },

  onEditBirthday(e) {
    this.setData({ editBabyBirthday: e.detail.value })
  },

  createFamily() {
    if (this.data.submitting) return
    const babyName = (this.data.babyName || '').trim()
    if (!babyName) {
      wx.showToast({ title: '请填写宝宝昵称', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    api
      .call('family', 'create', {
        name: (this.data.name || '').trim(),
        babyName,
        babyBirthday: this.data.babyBirthday,
        babyGender: this.data.babyGender
      }, { loading: true, loadingText: '创建中' })
      .then((family) => {
        app.setFamily(family)
        this.setData({ submitting: false, editing: false })
        wx.showToast({ title: '家庭已创建', icon: 'success' })
        return this.load()
      })
      .catch((err) => {
        this.setData({ submitting: false })
        api.toast(err)
      })
  },

  // 分享卡片带过来的邀请码，只尝试一次
  joinPending() {
    const code = this.pendingCode
    if (!code || this.data.submitting) return
    this.pendingCode = ''
    this.setData({ mode: 'join', code })
    this.joinFamily()
  },

  joinFamily() {
    if (this.data.submitting) return
    const code = (this.data.code || '').trim()
    if (code.length < 6) {
      wx.showToast({ title: '请输入完整的邀请码', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    api
      .call('family', 'join', { code }, { loading: true, loadingText: '加入中' })
      .then((family) => {
        app.setFamily(family)
        this.setData({ submitting: false })
        wx.showToast({ title: '已加入家庭', icon: 'success' })
        return this.load()
      })
      .catch((err) => {
        this.setData({ submitting: false })
        api.toast(err)
      })
  },

  toggleEdit() {
    const family = this.data.family
    if (!family) return
    this.setData({
      editing: !this.data.editing,
      editName: family.name,
      editBabyName: family.babyName,
      editBabyBirthday: family.babyBirthday || this.data.maxDate,
      editBabyGender: family.babyGender || 'boy'
    })
  },

  saveEdit() {
    if (this.data.submitting) return
    const family = this.data.family
    const babyName = (this.data.editBabyName || '').trim()
    if (!babyName) {
      wx.showToast({ title: '请填写宝宝昵称', icon: 'none' })
      return
    }

    const payload = {
      babyName,
      babyBirthday: this.data.editBabyBirthday,
      babyGender: this.data.editBabyGender
    }
    if (family.isOwner) payload.name = (this.data.editName || '').trim()

    this.setData({ submitting: true })
    api
      .call('family', 'update', payload, { loading: true, loadingText: '保存中' })
      .then((next) => {
        app.setFamily(next)
        this.setData({ submitting: false, editing: false })
        wx.showToast({ title: '已保存', icon: 'success' })
        return this.load()
      })
      .catch((err) => {
        this.setData({ submitting: false })
        api.toast(err)
      })
  },

  invite() {
    if (this.data.inviting) return
    this.setData({ inviting: true })
    api
      .call('family', 'invite', {}, { loading: true, loadingText: '生成中' })
      .then((res) => {
        this.setData({
          inviting: false,
          inviteCode: res.code,
          inviteText: expiryText(res.expiresAt)
        })
        wx.showToast({ title: '邀请码已生成', icon: 'success' })
      })
      .catch((err) => {
        this.setData({ inviting: false })
        api.toast(err)
      })
  },

  copyInvite() {
    const code = this.data.inviteCode
    if (!code) return
    const baby = (this.data.family && this.data.family.babyName) || '宝宝'
    wx.setClipboardData({
      data: `我在用「宝宝手账」记录${baby}的喂养和健康，打开小程序一起记录吧～邀请码：${code}（72 小时内有效）`,
      success: () => wx.showToast({ title: '邀请信息已复制', icon: 'success' })
    })
  },

  // 分享给好友：对方点开直接进入本页并自动加入
  onShareAppMessage() {
    const family = this.data.family
    const baby = (family && family.babyName) || '宝宝'
    const code = this.data.inviteCode
    return {
      title: `一起记录${baby}的日常`,
      path: code ? `/pages/family/family?code=${code}` : '/pages/family/family'
    }
  },

  removeMember(e) {
    const { openid, name } = e.currentTarget.dataset
    wx.showModal({
      title: '移除成员',
      content: `确定将「${name}」移出家庭吗？移除后对方将无法查看家庭记录。`,
      confirmText: '移除',
      confirmColor: '#e06c5a',
      success: (res) => {
        if (!res.confirm) return
        api
          .call('family', 'removeMember', { openid }, { loading: true, loadingText: '处理中' })
          .then((family) => {
            app.setFamily(family)
            wx.showToast({ title: '已移除', icon: 'success' })
            return this.load()
          })
          .catch((err) => api.toast(err))
      }
    })
  },

  leave() {
    const family = this.data.family
    if (!family) return
    const isOwner = family.isOwner
    const alone = this.data.members.length <= 1

    if (isOwner && !alone) {
      wx.showToast({ title: '请先移除其他成员', icon: 'none' })
      return
    }

    wx.showModal({
      title: isOwner ? '解散家庭' : '退出家庭',
      content: isOwner
        ? '解散后家庭内所有记录将被永久删除，且无法恢复。'
        : '退出后将无法查看该家庭的记录，可通过邀请码再次加入。',
      confirmText: isOwner ? '解散' : '退出',
      confirmColor: '#e06c5a',
      success: (res) => {
        if (!res.confirm) return
        api
          .call('family', 'leave', {}, { loading: true, loadingText: '处理中' })
          .then(() => {
            wx.showToast({ title: isOwner ? '已解散' : '已退出', icon: 'success' })
            return app
              .refresh()
              .catch(() => null)
              .then(() => {
                setTimeout(() => {
                  wx.navigateBack({
                    fail: () => wx.switchTab({ url: '/pages/index/index' })
                  })
                }, 600)
              })
          })
          .catch((err) => api.toast(err))
      }
    })
  }
})
