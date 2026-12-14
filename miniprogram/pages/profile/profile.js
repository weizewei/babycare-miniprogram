const app = getApp()
const api = require('../../utils/api')
const { ageInfo } = require('../../utils/date')

Page({
  data: {
    user: null,
    family: null,
    members: [],
    ageLabel: '',
    editing: false,
    draftName: '',
    draftAvatar: '',
    saving: false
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
    api
      .call('family', 'invite', {}, { loading: true, loadingText: '生成中' })
      .then((res) => {
        wx.showModal({
          title: '邀请家人',
          content: `邀请码：${res.code}\n72 小时内有效。家人在「创建 / 加入家庭」中输入邀请码即可加入。`,
          confirmText: '复制邀请码',
          cancelText: '关闭',
          success: (r) => {
            if (!r.confirm) return
            wx.setClipboardData({
              data: res.code,
              success: () => wx.showToast({ title: '已复制', icon: 'success' })
            })
          }
        })
      })
      .catch((err) => api.toast(err))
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
