-- 宝宝手账 · 云托管 MySQL 初始化脚本
-- 适用于 MySQL 5.7 / 8.0，可在云托管 MySQL 控制台「导入 SQL」执行

CREATE DATABASE IF NOT EXISTS babycare DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE babycare;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  openid VARCHAR(64) NOT NULL COMMENT '微信 openid，服务端写入',
  nick_name VARCHAR(20) NOT NULL DEFAULT '新手爸妈',
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_openid (openid)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '用户资料';

CREATE TABLE IF NOT EXISTS families (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(20) NOT NULL,
  baby_name VARCHAR(12) NOT NULL DEFAULT '',
  baby_birthday CHAR(10) NOT NULL DEFAULT '' COMMENT 'YYYY-MM-DD',
  baby_gender VARCHAR(8) NOT NULL DEFAULT '' COMMENT 'boy / girl / 空',
  owner_openid VARCHAR(64) NOT NULL,
  invite_code VARCHAR(12) NOT NULL,
  invite_expires_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_invite_code (invite_code),
  KEY idx_owner (owner_openid)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '家庭';

CREATE TABLE IF NOT EXISTS family_members (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  family_id BIGINT UNSIGNED NOT NULL,
  openid VARCHAR(64) NOT NULL,
  nick_name VARCHAR(20) NOT NULL DEFAULT '家人',
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  role VARCHAR(12) NOT NULL DEFAULT 'member' COMMENT 'owner / member',
  joined_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_openid (openid) COMMENT '一个用户同一时间只属于一个家庭',
  KEY idx_family (family_id),
  CONSTRAINT fk_member_family FOREIGN KEY (family_id) REFERENCES families (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '家庭成员，最多 8 人由业务层加锁校验';

CREATE TABLE IF NOT EXISTS records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  family_id BIGINT UNSIGNED NOT NULL,
  type VARCHAR(10) NOT NULL COMMENT 'feed / diaper / temp',
  feed_type VARCHAR(10) NOT NULL DEFAULT '' COMMENT 'breast / bottle',
  side VARCHAR(10) NOT NULL DEFAULT '' COMMENT 'left / right / both',
  amount INT NOT NULL DEFAULT 0 COMMENT '瓶喂奶量 ml',
  duration INT NOT NULL DEFAULT 0 COMMENT '亲喂时长 min',
  diaper_type VARCHAR(10) NOT NULL DEFAULT '' COMMENT 'pee / poop / mixed',
  poop_color VARCHAR(10) NOT NULL DEFAULT '',
  temperature DECIMAL(3, 1) NOT NULL DEFAULT 0.0,
  temp_method VARCHAR(12) NOT NULL DEFAULT '',
  note VARCHAR(60) NOT NULL DEFAULT '',
  recorded_at DATETIME(3) NOT NULL,
  date_key CHAR(10) NOT NULL COMMENT '北京时间日期 YYYY-MM-DD',
  created_by VARCHAR(64) NOT NULL,
  created_by_name VARCHAR(20) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NULL,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY idx_family_date (family_id, date_key, recorded_at),
  KEY idx_family_time (family_id, recorded_at),
  KEY idx_member_created (family_id, created_by, created_at),
  CONSTRAINT fk_record_family FOREIGN KEY (family_id) REFERENCES families (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = '照护记录';
