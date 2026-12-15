const app = getApp()
const api = require('../../utils/api')
const { ageInfo } = require('../../utils/date')

function expiryText(value) {
  if (!value) return ''
  const d = new Date(value)
  if (d.getTime() < Date.now()) return '邀请码已过期，请重新生成'
  return `有效期至 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

Page({
  data: {
    user: null,
    family: null,
    members: [],
    ageLabel: '',
    editing: false,
    draftName: '',
    draftAvatar: '',
    saving: false,
    inviting: false,
    inviteCode: '',
    inviteText: ''
  },

  onShow() {
    this.sync()
  },

  sync() {
    return app.ready().then(() => {
      const apply = () => {
        const user = app.globalData.user
        const family = app.globalData.family
        this.setData({
          user,
          family,
          ageLabel: family ? ageInfo(family.babyBirthday).label : '',
          members: family
            ? (family.members || []).map((m) =>
                Object.assign({}, m, { initial: (m.nickName || '家').slice(0, 1) })
              )
            : []
        })
      }
      return app
        .refresh()
        .then(apply)
        .catch(apply)
    })
  },

  toggleEdit() {
    const editing = !this.data.editing
    const user = this.data.user || {}
    this.setData({
      editing,
      draftName: editing ? user.nickName || '' : '',
      draftAvatar: editing ? user.avatarUrl || '' : ''
    })
  },

  onChooseAvatar(e) {
    this.setData({ draftAvatar: e.detail.avatarUrl })
  },

  onNameInput(e) {
    this.setData({ draftName: e.detail.value })
  },

  uploadAvatar() {
    const path = this.data.draftAvatar
    if (!path || /^(cloud:\/\/|https:\/\/)/.test(path)) {
      return Promise.resolve(path || '')
    }
    return wx.cloud
      .uploadFile({
        cloudPath: `avatars/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`,
        filePath: path
      })
      .then((res) => res.fileID)
  },

  saveProfile() {
    if (this.data.saving) return
    const nickName = (this.data.draftName || '').trim()
    if (!nickName) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }

    this.setData({ saving: true })
    this.uploadAvatar()
      .then((avatarUrl) =>
        api.call('login', 'updateProfile', { nickName, avatarUrl }, { loading: true, loadingText: '保存中' })
      )
      .then((res) => {
        app.setUser(Object.assign({}, app.globalData.user, res.user))
        this.setData({ saving: false, editing: false })
        this.sync()
        wx.showToast({ title: '已保存', icon: 'success' })
      })
      .catch((err) => {
        this.setData({ saving: false })
        api.toast(err)
      })
  },

  invite() {
    if (!this.data.family) {
      this.goFamily()
      return
    }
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

  // 分享给好友：对方点开直接进入家庭页并自动加入
  onShareAppMessage() {
    const code = this.data.inviteCode
    const baby = (this.data.family && this.data.family.babyName) || '宝宝'
    return {
      title: `一起记录${baby}的日常`,
      path: code ? `/pages/family/family?code=${code}` : '/pages/family/family'
    }
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' })
  },

  showPrivacy() {
    wx.showModal({
      title: '数据与隐私',
      content:
        '记录保存在微信云开发数据库，仅同一家庭的成员可见。服务端会校验身份与家庭关系，不采集手机号等敏感信息。你可以随时删除记录、移除成员或解散家庭。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  showAbout() {
    wx.showModal({
      title: '关于宝宝手账',
      content:
        '记录新生儿的喂养、排尿排便与体温，帮助家人协同照护。数据仅供参考，不能替代医生诊断。',
      showCancel: false,
      confirmText: '好的'
    })
  }
})
