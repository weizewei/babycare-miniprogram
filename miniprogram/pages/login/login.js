const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    nickName: '',
    avatarUrl: '',
    agreed: false,
    submitting: false,
    error: ''
  },

  onLoad() {
    app.ready().then(() => {
      const user = app.globalData.user
      if (user) {
        this.setData({
          nickName: user.nickName === '新手爸妈' ? '' : user.nickName,
          avatarUrl: user.avatarUrl || ''
        })
      }
      this.setData({ error: app.globalData.error || '' })
    })
  },

  onChooseAvatar(e) {
    this.setData({ avatarUrl: e.detail.avatarUrl })
  },

  onNameInput(e) {
    this.setData({ nickName: e.detail.value })
  },

  toggleAgree() {
    this.setData({ agreed: !this.data.agreed })
  },

  showPrivacy() {
    wx.showModal({
      title: '数据与隐私说明',
      content:
        '我们仅使用微信提供的匿名身份标识来区分账号，不获取手机号。你填写的昵称、头像与宝宝记录保存在微信云开发数据库，只有同一家庭的成员可以查看。你可以随时删除记录、退出家庭或解散家庭。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  uploadAvatar() {
    const path = this.data.avatarUrl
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

  onSkip() {
    wx.setStorageSync('onboarded', true)
    wx.reLaunch({ url: '/pages/index/index' })
  },

  onLogin() {
    if (this.data.submitting) return
    if (!this.data.agreed) {
      wx.showToast({ title: '请先阅读并同意隐私说明', icon: 'none' })
      return
    }
    const nickName = (this.data.nickName || '').trim()
    if (!nickName) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    app
      .ready()
      .then(() => {
        if (app.globalData.error) throw new Error(app.globalData.error)
        return this.uploadAvatar()
      })
      .then((avatarUrl) =>
        api.call('login', 'updateProfile', { nickName, avatarUrl }, { loading: true, loadingText: '登录中' })
      )
      .then((res) => {
        app.setUser(Object.assign({}, app.globalData.user, res.user))
        wx.setStorageSync('onboarded', true)
        wx.reLaunch({ url: '/pages/index/index' })
      })
      .catch((err) => {
        this.setData({ submitting: false, error: err.message || '' })
        api.toast(err)
      })
  }
})
