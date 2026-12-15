// 后端接入方式
// cloudrun：微信云托管 + MySQL（服务仓库 babycare-service，支持 MySQL，推荐）
// cloud   ：云开发云函数 + 云数据库（cloudfunctions/ 目录，回退方案）
const backend = 'cloudrun'

module.exports = {
  backend,

  // 云开发环境 ID，callContainer 也依赖它
  cloudEnv: 'prod-d2g6l7s3609f34c43',

  // 云托管服务名称，必须与控制台「服务设置」里的名称一致
  cloudRunService: 'express-h8ki'
}
