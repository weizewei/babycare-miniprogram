const api = require('./utils/api')
const config = require('./utils/config')

App({
  globalData: {
    // 云开发 / 云托管共用的环境 ID，留空则使用默认环境，例如 'babycare-1g2h3i'
    env: config.cloudEnv,
    user: null,
    family: null,
    error: ''
  },

  onLaunch() {
    if (!wx.cloud) {
      this.globalData.error = '当前微信版本过低，无法使用云开发能力'
      return
    }
    const options = { traceUser: true }
    if (this.globalData.env) options.env = this.globalData.env
    wx.cloud.init(options)
    this.initPromise = this.bootstrap()

    // 首次使用时进入欢迎 / 资料页
    if (!wx.getStorageSync('onboarded')) {
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' })
      }, 0)
    }
  },

  bootstrap() {
    return api
      .call('login', 'init')
      .then((data) => {
        this.globalData.user = data.user
        this.globalData.family = data.family
        this.globalData.error = ''
        return data
      })
      .catch((err) => {
        this.globalData.error = err.message || '服务初始化失败'
        console.error('[bootstrap]', err)
        return null
      })
  },

  // 页面在 onShow 时调用，确保首次启动的请求已经完成
  ready() {
    return this.initPromise || Promise.resolve(null)
  },

  // 重新拉取用户与家庭信息（加入/退出家庭后调用）
  refresh() {
    return api
      .call('login', 'init')
      .then((data) => {
        this.globalData.user = data.user
        this.globalData.family = data.family
        this.globalData.error = ''
        return data
      })
  },

  setFamily(family) {
    this.globalData.family = family
  },

  setUser(user) {
    this.globalData.user = user
  }
})
