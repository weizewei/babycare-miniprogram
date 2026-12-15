// 进程内滑动窗口限流，挡掉脚本刷接口；单实例部署足够，多实例需换成 Redis
function createLimiter({ windowMs = 60000, max = 120 } = {}) {
  const buckets = new Map()
  const timer = setInterval(() => buckets.clear(), windowMs)
  if (timer.unref) timer.unref()

  return function allow(key) {
    const now = Date.now()
    const bucket = buckets.get(key)
    if (!bucket || now - bucket.start >= windowMs) {
      buckets.set(key, { start: now, count: 1 })
      return true
    }
    bucket.count += 1
    return bucket.count <= max
  }
}

module.exports = { createLimiter }
