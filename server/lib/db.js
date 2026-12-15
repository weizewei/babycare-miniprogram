const mysql = require('mysql2/promise')

// 云托管 MySQL 控制台给的是「内网地址:端口」，这里兼容 host 里带端口和分开配置两种写法
function resolveHost() {
  const raw = String(process.env.MYSQL_HOST || '').trim()
  const matched = /^([^:]+):(\d+)$/.exec(raw)
  if (matched) return { host: matched[1], port: Number(matched[2]) }
  return { host: raw || '127.0.0.1', port: Number(process.env.MYSQL_PORT || 3306) }
}

const target = resolveHost()

// 全部 SQL 使用参数化占位符，禁止拼接用户输入
const pool = mysql.createPool({
  host: target.host,
  port: target.port,
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'babycare',
  waitForConnections: true,
  connectionLimit: Number(process.env.MYSQL_POOL_SIZE || 10),
  queueLimit: 0,
  charset: 'utf8mb4_general_ci',
  // 统一按 UTC 读写 DATETIME，日期键（dateKey）单独按北京时间计算
  timezone: 'Z'
})

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params)
  return rows
}

// 事务：回调内使用同一个连接执行 conn.query
async function withTransaction(fn) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    try {
      await conn.rollback()
    } catch (e) {
      console.error('rollback failed', e)
    }
    throw err
  } finally {
    conn.release()
  }
}

module.exports = { pool, query, withTransaction }
