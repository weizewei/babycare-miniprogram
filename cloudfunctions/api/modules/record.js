const { ok, fail } = require('../lib/response')
const { _, records } = require('../lib/db')
const { cleanText, pick, clampNumber, dateKeyOf, isDateKey } = require('../lib/validate')
const { findFamily, isOwner } = require('../lib/context')

const TYPES = ['feed', 'diaper', 'temp']
const FEED_TYPES = ['breast', 'bottle', 'formula']
const SIDES = ['left', 'right', 'both']
const DIAPER_TYPES = ['pee', 'poop', 'mixed']
const POOP_COLORS = ['yellow', 'green', 'brown', 'black', 'red']
const TEMP_METHODS = ['axillary', 'ear', 'forehead', 'rectal']

const MAX_BACKFILL_DAYS = 30
const DAILY_LIMIT = 300

// 构造并校验记录内容，add / update 共用
function buildRecord(payload) {
  const type = pick(payload.type, TYPES)
  if (!type) return { error: '记录类型不正确' }

  const now = Date.now()
  let ts = Number(payload.recordedAt)
  if (!isFinite(ts) || ts <= 0) ts = now
  if (ts > now + 10 * 60 * 1000) return { error: '记录时间不能晚于当前时间' }
  if (ts < now - MAX_BACKFILL_DAYS * 86400000) return { error: '只能补录 30 天内的记录' }

  const value = {
    type,
    note: cleanText(payload.note, 60),
    recordedAt: new Date(ts),
    dateKey: dateKeyOf(ts),
    // 各类型字段统一初始化，避免修改类型后残留旧字段
    feedType: '',
    side: '',
    amount: 0,
    duration: 0,
    diaperType: '',
    poopColor: '',
    temperature: 0,
    tempMethod: ''
  }

  if (type === 'feed') {
    const feedType = pick(payload.feedType, FEED_TYPES)
    if (!feedType) return { error: '请选择喂养方式' }
    value.feedType = feedType
    if (feedType === 'breast') {
      value.side = pick(payload.side, SIDES, 'both')
      value.duration = Math.round(clampNumber(payload.duration, 0, 120, 0))
      if (value.duration <= 0) return { error: '请填写亲喂时长' }
    } else {
      value.amount = Math.round(clampNumber(payload.amount, 0, 500, 0))
      if (value.amount <= 0) return { error: '请填写奶量' }
    }
  } else if (type === 'diaper') {
    const diaperType = pick(payload.diaperType, DIAPER_TYPES)
    if (!diaperType) return { error: '请选择尿布类型' }
    value.diaperType = diaperType
    if (diaperType !== 'pee') {
      value.poopColor = pick(payload.poopColor, POOP_COLORS, '')
    }
  } else {
    const temperature = Number(Number(payload.temperature).toFixed(1))
    if (!isFinite(temperature) || temperature < 34 || temperature > 43) {
      return { error: '体温应在 34.0 ~ 43.0℃ 之间' }
    }
    value.temperature = temperature
    value.tempMethod = pick(payload.tempMethod, TEMP_METHODS, 'axillary')
  }

  return { value }
}

function canEdit(record, family, openid) {
  return record.createdBy === openid || isOwner(family, openid)
}

const handlers = {
  async add(openid, payload, user) {
    const family = await findFamily(openid)
    if (!family) return fail(403, '请先创建或加入家庭')

    const built = buildRecord(payload)
    if (built.error) return fail(400, built.error)

    // 简单的频率限制，防止脚本刷数据
    const recent = await records
      .where({
        familyId: family._id,
        createdBy: openid,
        createdAt: _.gte(new Date(Date.now() - 86400000))
      })
      .count()
    if (recent.total >= DAILY_LIMIT) return fail(429, '记录太频繁，请稍后再试')

    const doc = Object.assign({}, built.value, {
      familyId: family._id,
      createdBy: openid,
      createdByName: (user && user.nickName) || '家人',
      createdAt: new Date()
    })

    const added = await records.add({ data: doc })
    return ok({ id: added._id, record: Object.assign({ _id: added._id }, doc) })
  },

  async list(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return ok({ records: [] })

    const limit = Math.min(100, Math.max(1, Math.round(Number(payload.limit) || 50)))
    const skip = Math.max(0, Math.round(Number(payload.skip) || 0))
    const where = { familyId: family._id }

    if (TYPES.indexOf(payload.type) > -1) where.type = payload.type

    if (isDateKey(payload.dateKey)) {
      where.dateKey = payload.dateKey
    } else if (isDateKey(payload.from) || isDateKey(payload.to)) {
      const from = isDateKey(payload.from) ? payload.from : '2000-01-01'
      const to = isDateKey(payload.to) ? payload.to : '2099-12-31'
      where.dateKey = _.gte(from).and(_.lte(to))
    }

    const res = await records.where(where).orderBy('recordedAt', 'desc').skip(skip).limit(limit).get()
    return ok({ records: res.data })
  },

  async update(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(403, '请先创建或加入家庭')

    const id = cleanText(payload.id, 64)
    if (!id) return fail(400, '参数错误')

    const res = await records.where({ _id: id, familyId: family._id }).limit(1).get()
    const record = res.data[0]
    if (!record) return fail(404, '记录不存在')
    if (!canEdit(record, family, openid)) return fail(403, '只能修改自己创建的记录')

    const built = buildRecord(Object.assign({}, record, payload))
    if (built.error) return fail(400, built.error)

    await records.where({ _id: id, familyId: family._id }).update({
      data: Object.assign({}, built.value, { updatedAt: new Date(), updatedBy: openid })
    })
    return ok({ id })
  },

  async remove(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return fail(403, '请先创建或加入家庭')

    const id = cleanText(payload.id, 64)
    if (!id) return fail(400, '参数错误')

    const res = await records.where({ _id: id, familyId: family._id }).limit(1).get()
    const record = res.data[0]
    if (!record) return fail(404, '记录不存在')
    if (!canEdit(record, family, openid)) return fail(403, '只能删除自己创建的记录')

    await records.where({ _id: id, familyId: family._id }).remove()
    return ok({ id })
  }
}

module.exports = handlers
