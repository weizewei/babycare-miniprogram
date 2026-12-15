const { query } = require('../lib/db')
const { ok } = require('../lib/response')
const { isDateKey, todayKey } = require('../lib/validate')
const { findFamily } = require('../lib/context')
const { shapeRecord, RECORD_COLUMNS } = require('../lib/presenter')

// 单次报表最多读取 3000 条，足够覆盖 30 天的家庭记录
const RANGE_LIMIT = 3000
const DAY_LIMIT = 1000

function shiftKey(key, offset) {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

async function fetchRange(familyId, from, to) {
  const rows = await query(
    `SELECT ${RECORD_COLUMNS} FROM records
      WHERE family_id = ? AND date_key BETWEEN ? AND ?
      ORDER BY recorded_at ASC LIMIT ?`,
    [familyId, from, to, RANGE_LIMIT]
  )
  return rows.map(shapeRecord)
}

function emptySummary() {
  return {
    feedCount: 0,
    feedMl: 0,
    breastMinutes: 0,
    diaperCount: 0,
    peeCount: 0,
    poopCount: 0,
    tempCount: 0,
    tempSum: 0,
    maxTemp: 0,
    minTemp: 0,
    lastFeedAt: null,
    lastRecordAt: null,
    lastTempAt: null,
    lastTempValue: 0
  }
}

function accumulate(target, record) {
  if (!target.lastRecordAt || new Date(record.recordedAt) > new Date(target.lastRecordAt)) {
    target.lastRecordAt = record.recordedAt
  }

  if (record.type === 'feed') {
    target.feedCount += 1
    target.feedMl += Number(record.amount) || 0
    target.breastMinutes += Number(record.duration) || 0
    if (!target.lastFeedAt || new Date(record.recordedAt) > new Date(target.lastFeedAt)) {
      target.lastFeedAt = record.recordedAt
    }
  } else if (record.type === 'diaper') {
    target.diaperCount += 1
    if (record.diaperType === 'pee') target.peeCount += 1
    if (record.diaperType === 'poop') target.poopCount += 1
    if (record.diaperType === 'mixed') {
      target.peeCount += 1
      target.poopCount += 1
    }
  } else if (record.type === 'temp') {
    const value = Number(record.temperature) || 0
    target.tempCount += 1
    target.tempSum += value
    target.maxTemp = target.maxTemp ? Math.max(target.maxTemp, value) : value
    target.minTemp = target.minTemp ? Math.min(target.minTemp, value) : value
    if (!target.lastTempAt || new Date(record.recordedAt) > new Date(target.lastTempAt)) {
      target.lastTempAt = record.recordedAt
      target.lastTempValue = value
    }
  }
}

function avgFeedGap(records) {
  const times = records
    .filter((r) => r.type === 'feed')
    .map((r) => new Date(r.recordedAt).getTime())
    .sort((a, b) => a - b)
  if (times.length < 2) return 0
  let total = 0
  let count = 0
  for (let i = 1; i < times.length; i++) {
    const gap = (times[i] - times[i - 1]) / 60000
    // 只统计 12 小时以内的间隔，避免把夜间长觉算进去
    if (gap > 0 && gap <= 720) {
      total += gap
      count += 1
    }
  }
  return count ? Math.round(total / count) : 0
}

function round1(value) {
  return Math.round(value * 10) / 10
}

const handlers = {
  // 今日概况
  async summary(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return ok({ summary: null })

    const key = isDateKey(payload.dateKey) ? payload.dateKey : todayKey()
    const rows = await query(
      `SELECT ${RECORD_COLUMNS} FROM records
        WHERE family_id = ? AND date_key = ?
        ORDER BY recorded_at ASC LIMIT ?`,
      [family.id, key, DAY_LIMIT]
    )
    const list = rows.map(shapeRecord)

    const summary = emptySummary()
    list.forEach((record) => accumulate(summary, record))

    return ok({
      dateKey: key,
      serverNow: Date.now(),
      summary: Object.assign(summary, {
        records: list.length,
        avgTemp: summary.tempCount ? round1(summary.tempSum / summary.tempCount) : 0
      })
    })
  },

  // 多日报表
  async range(openid, payload) {
    const family = await findFamily(openid)
    if (!family) return ok(null)

    const days = [7, 14, 30].indexOf(Number(payload.days)) > -1 ? Number(payload.days) : 7
    const to = isDateKey(payload.to) ? payload.to : todayKey()
    const from = shiftKey(to, -(days - 1))

    const list = await fetchRange(family.id, from, to)

    const totals = emptySummary()
    const dailyMap = {}
    const feedSplit = { breast: 0, bottle: 0 }
    const temps = []

    for (let i = 0; i < days; i++) {
      const key = shiftKey(from, i)
      dailyMap[key] = {
        date: key,
        feedCount: 0,
        feedMl: 0,
        breastMinutes: 0,
        diaperCount: 0,
        peeCount: 0,
        poopCount: 0,
        tempCount: 0,
        tempSum: 0,
        tempMax: 0
      }
    }

    list.forEach((record) => {
      accumulate(totals, record)
      const day = dailyMap[record.dateKey]
      if (day) {
        if (record.type === 'feed') {
          day.feedCount += 1
          day.feedMl += Number(record.amount) || 0
          day.breastMinutes += Number(record.duration) || 0
        } else if (record.type === 'diaper') {
          day.diaperCount += 1
          if (record.diaperType === 'pee' || record.diaperType === 'mixed') day.peeCount += 1
          if (record.diaperType === 'poop' || record.diaperType === 'mixed') day.poopCount += 1
        } else if (record.type === 'temp') {
          const value = Number(record.temperature) || 0
          day.tempCount += 1
          day.tempSum += value
          day.tempMax = day.tempMax ? Math.max(day.tempMax, value) : value
          temps.push({ at: record.recordedAt, value })
        }
      }
      if (record.type === 'feed') {
        if (record.feedType === 'breast') feedSplit.breast += 1
        else feedSplit.bottle += 1
      }
    })

    const daily = Object.keys(dailyMap)
      .sort()
      .map((key) => {
        const day = dailyMap[key]
        const tempAvg = day.tempCount ? round1(day.tempSum / day.tempCount) : 0
        delete day.tempSum
        return Object.assign(day, { tempAvg })
      })

    return ok({
      days,
      from,
      to,
      serverNow: Date.now(),
      totals: {
        feedCount: totals.feedCount,
        feedMl: totals.feedMl,
        breastMinutes: totals.breastMinutes,
        diaperCount: totals.diaperCount,
        peeCount: totals.peeCount,
        poopCount: totals.poopCount,
        tempCount: totals.tempCount,
        avgTemp: totals.tempCount ? round1(totals.tempSum / totals.tempCount) : 0,
        maxTemp: round1(totals.maxTemp),
        minTemp: round1(totals.minTemp),
        avgFeedGapMin: avgFeedGap(list)
      },
      daily,
      feedSplit,
      temps: temps.sort((a, b) => new Date(a.at) - new Date(b.at)).slice(-60),
      records: list.length
    })
  }
}

module.exports = handlers
