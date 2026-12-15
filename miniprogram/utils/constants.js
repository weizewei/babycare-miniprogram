const RECORD_TYPES = [
  { key: 'feed', label: '喂养', icon: '🍼', color: '#4fa98a', bg: '#e7f4ee' },
  { key: 'diaper', label: '尿布', icon: '💧', color: '#5b9bd5', bg: '#e9f2fb' },
  { key: 'temp', label: '体温', icon: '🌡️', color: '#e8896b', bg: '#fcede8' }
]

const FEED_TYPES = [
  { key: 'breast', label: '亲喂' },
  { key: 'bottle', label: '瓶喂' },
  { key: 'formula', label: '奶粉' }
]

const SIDES = [
  { key: 'left', label: '左侧' },
  { key: 'right', label: '右侧' },
  { key: 'both', label: '双侧' }
]

const DIAPER_TYPES = [
  { key: 'pee', label: '小便' },
  { key: 'poop', label: '大便' },
  { key: 'mixed', label: '混合' }
]

const POOP_COLORS = [
  { key: 'yellow', label: '金黄' },
  { key: 'green', label: '绿色' },
  { key: 'brown', label: '棕色' },
  { key: 'black', label: '黑色' },
  { key: 'red', label: '红色' }
]

const TEMP_METHODS = [
  { key: 'axillary', label: '腋温' },
  { key: 'ear', label: '耳温' },
  { key: 'forehead', label: '额温' },
  { key: 'rectal', label: '肛温' }
]

const GENDERS = [
  { key: 'boy', label: '男宝' },
  { key: 'girl', label: '女宝' }
]

function labelOf(list, key, fallback) {
  const item = list.filter((i) => i.key === key)[0]
  return item ? item.label : fallback || ''
}

function typeMeta(key) {
  return RECORD_TYPES.filter((t) => t.key === key)[0] || RECORD_TYPES[0]
}

module.exports = {
  RECORD_TYPES,
  FEED_TYPES,
  SIDES,
  DIAPER_TYPES,
  POOP_COLORS,
  TEMP_METHODS,
  GENDERS,
  labelOf,
  typeMeta
}
