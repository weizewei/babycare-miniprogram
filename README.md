# 宝宝手账 · 新生儿照护记录小程序

一个用于记录新生儿 **喂养 / 排尿排便 / 体温** 的微信小程序，支持家庭成员共同记录、当日概况和趋势报表。前端为原生小程序，后端默认使用 **微信云托管 + MySQL**（自建 Node 服务），并保留 **微信云开发**（云函数 + 云数据库）作为回退方案。

## 功能

- **快速记录**：喂养（亲喂 / 瓶喂 / 奶粉、侧别、时长、奶量）、尿布（小便 / 大便 / 混合、颜色）、体温（测量方式、0.1℃ 精度），支持补录 30 天内任意时间与备注。
- **少填一次**：点首页快捷按钮会带入上次填写的内容（时间默认为现在），确认即可保存；保存后 4 秒内可撤销。
- **今日概况**：今日喂养次数、奶量、尿布次数、最近体温、距上次喂养多久，以及按时间倒序的记录时间线。
- **数据报表**：近 7 / 14 / 30 天的每日趋势（喂养次数 / 奶量 / 尿布次数）、喂养构成、平均喂养间隔、体温平均 / 最高 / 最低。
- **家庭协同**：创建家庭、生成邀请码，或直接把小程序卡片分享给对方（点开自动加入，72 小时有效、最多 8 人）、成员管理与移除、退出或解散家庭。
- **账号**：微信自动登录（openid 识别），首次使用设置头像与昵称。
- **安全**：身份由服务端获取不可伪造、家庭级数据隔离、角色权限、邀请码轮换、输入校验、频率限制、参数化 SQL、关闭公网访问。

## 技术架构

```
小程序（原生 WXML/WXSS/JS）
        │
        ├─ wx.cloud.callContainer  ──▶  云托管服务 babycare-api（Node 20 + Express）
        │                                   ├── POST /api  按 scope.action 路由
        │                                   ├── 鉴权：X-WX-OPENID（平台注入）
        │                                   └── mysql2 连接池（全参数化 SQL）
        │                                            │
        │                                            ▼
        │                                  云托管 MySQL 5.7 / 8.0
        │                                   users / families / family_members / records
        │
        └─ wx.cloud.callFunction   ──▶  云函数 api（回退方案，云数据库）
```

两种后端共用同一份接口契约：请求 `{ scope, action, ...payload }`，响应 `{ code: 0, data }` 或 `{ code, message }`。前端在 `miniprogram/utils/config.js` 里一行切换。

目录结构：

```
babycare/
├── project.config.json          # 开发者工具项目配置（需替换 AppID）
├── miniprogram/
│   ├── app.js / app.json / app.wxss
│   ├── pages/
│   │   ├── login/               # 首次使用：昵称、头像、隐私确认
│   │   ├── index/               # 今日概况
│   │   ├── record/              # 记录列表（按日浏览）
│   │   ├── stats/               # 报表
│   │   ├── profile/             # 我的
│   │   └── family/              # 家庭创建 / 加入 / 成员管理
│   ├── components/record-sheet/ # 通用「记一笔」底部弹层
│   ├── utils/                   # config、api 封装、日期、常量、记录描述
│   └── images/                  # TabBar 图标
├── cloudfunctions/api/          # 云开发云函数（回退方案）
```

云托管服务端在独立仓库 [babycare-service](https://github.com/weizewei/babycare-service)（根目录含 `Dockerfile`），本仓库只保留小程序与回退用的云函数。

## 快速开始（云托管 + MySQL）

### 1. 准备小程序账号

在 [微信公众平台](https://mp.weixin.qq.com/) 注册小程序并获取 **AppID**（云托管与云开发都不支持测试号 `touristappid`）。

云托管官方文档中的开通对象是小程序 / 小游戏 / 公众号 / 小商店，**未把「微信认证」列为前置条件**，个人主体通常也能开通；最终以控制台是否放行为准。若你的账号在控制台被拦截，直接走文末的 **方案 B：云开发**（此时数据库为云数据库，不是 MySQL）。

### 2. 导入项目

用微信开发者工具「导入项目」，选择本目录。`appid` 已填为 `wx6b264f9e00bb5a04`，换小程序时改 `project.config.json` 的 `appid`。

### 3. 开通云托管与 MySQL

1. 开发者工具 →「云开发」→ 开通环境（记下环境 ID）。
2. 控制台 →「云托管」→ 新建服务（服务名记下来，本项目当前是 `express-h8ki`，要改名需同步改 `config.js` 的 `cloudRunService`），勾选「开启内网访问」。
3. 控制台 →「云托管」→「MySQL」→ 开通实例（5.7 / 8.0 均可，Serverless 按量计费），创建数据库 `babycare`，记下**内网地址、端口、用户名、密码**。

### 4. 初始化表结构

在 MySQL 控制台「导入 SQL」，或把服务仓库里的 [schema.sql](https://github.com/weizewei/babycare-service/blob/master/sql/schema.sql) 下载后执行：

```bash
mysql -h <内网地址> -P 3306 -u <用户名> -p < schema.sql
```

脚本会创建 `users`、`families`、`family_members`、`records` 四张表及索引、外键。

### 5. 配置环境变量

云托管服务 →「服务设置」→「环境变量」，按下表填写（值来自第 3 步的 MySQL 信息）：

| 变量 | 说明 |
| --- | --- |
| `MYSQL_ADDRESS` | MySQL 内网地址（云托管自动注入），兼容 `MYSQL_HOST`；支持 `10.0.0.8` 或 `10.0.0.8:3306` |
| `MYSQL_PORT` | 端口默认 `3306`；地址里已带端口时以地址为准 |
| `MYSQL_USERNAME` | 数据库账号（云托管自动注入），兼容 `MYSQL_USER` |
| `MYSQL_PASSWORD` | 数据库密码 |
| `MYSQL_DATABASE` | 数据库名，`babycare` |
| `MYSQL_POOL_SIZE` | 连接池大小，默认 `10` |
| `ALLOW_DEV_OPENID` | **仅本地调试**设为 `1`；线上不要设置 |

`PORT` 由平台注入（默认 80），无需手动配置。

### 6. 部署后端

云托管服务 →「部署」→ 选择 GitHub 仓库 **`weizewei/babycare-service`**（根目录就是服务端代码，含 `Dockerfile`），等待构建完成。

服务「网络设置」中 **关闭公网访问**，只保留小程序内网调用。这样 `X-WX-OPENID` 只能由微信平台注入，外部无法伪造身份。

### 7. 配置小程序

修改 `miniprogram/utils/config.js`（当前已填好环境 `prod-d2g6l7s3609f34c43`，换环境时改这里）：

```js
module.exports = {
  backend: 'cloudrun',        // 使用云托管；回退云开发时改成 'cloud'
  cloudEnv: 'prod-d2g6l7s3609f34c43', // 云开发环境 ID（callContainer 依赖它）
  cloudRunService: 'express-h8ki'  // 控制台里的服务名称
}
```

### 8. 运行

编译预览。首次进入为欢迎页：设置头像昵称 → 同意隐私说明 → 登录 → 首页「创建 / 加入家庭」→ 开始记录。

邀请家人：家庭页或「我的」→ 生成邀请码 → 家人在「加入家庭」中输入。

### 9. 上线前检查

- 小程序后台 →「设置 → 服务内容声明 → 用户隐私保护指引」：声明头像、昵称的使用。
- 云托管服务确认：公网访问已关闭、环境变量里没有 `ALLOW_DEV_OPENID`、实例数 ≥ 1。
- 本地开发可用 `ALLOW_DEV_OPENID=1` + 请求头 `X-Dev-Openid` 直接 curl 调试，**不要带到线上**。
- 云开发（方案 B）若同时保留，还需在云开发控制台 → 存储 → 权限设置：`所有用户可读，仅创建者可写`，否则其他家庭成员看不到头像。

## 方案 B：回退到云开发（无 MySQL）

当云托管无法开通时使用，数据库为云数据库（文档型），数据模型与接口保持一致：

1. 开发者工具「云开发」→ 开通环境，记下环境 ID，填入 `miniprogram/utils/config.js` 的 `cloudEnv`。
2. 云开发控制台 → 数据库，新建 `users`、`families`、`records` 三个集合。
   **安全规则**：三个集合都设为「所有用户不可读写」（`{"read": false, "write": false}`）。客户端不直接访问数据库，所有读写都经过云函数。
   **建议索引**：`users.openid` 唯一、`families.inviteCode` 唯一、`families["members.openid"]` 普通、`records` 的 `familyId + dateKey`、`familyId + recordedAt`、`createdBy + createdAt` 组合索引。
3. 右键 `cloudfunctions/api` →「上传并部署：云端安装依赖」。
4. 把 `miniprogram/utils/config.js` 的 `backend` 改成 `'cloud'`。

> 注意：云开发自 2026-10-20 起，云数据库型环境不再支持启用 MySQL，只能使用文档型 / PostgreSQL。若必须要 MySQL，只能走云托管（或在云函数里用 `mysql2` 连外部 MySQL）。

## 数据模型（MySQL）

### users

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | bigint | 主键 |
| `openid` | varchar(64) | 微信用户唯一标识，唯一索引 |
| `nick_name` | varchar(20) | 昵称 |
| `avatar_url` | varchar(500) | 头像地址 |
| `created_at` / `updated_at` | datetime(3) | 时间戳（UTC） |

### families

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | bigint | 主键 |
| `name` | varchar(20) | 家庭名称 |
| `baby_name` | varchar(12) | 宝宝昵称 |
| `baby_birthday` | char(10) | `YYYY-MM-DD` |
| `baby_gender` | varchar(8) | `boy` / `girl` / 空 |
| `owner_openid` | varchar(64) | 创建者 |
| `invite_code` | varchar(12) | 6~8 位邀请码，唯一索引 |
| `invite_expires_at` | datetime(3) | 邀请码过期时间（72 小时） |

### family_members

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `family_id` | bigint | 外键 → `families.id`，级联删除 |
| `openid` | varchar(64) | 唯一索引，一个用户同一时间只属于一个家庭 |
| `nick_name` / `avatar_url` | varchar | 成员展示信息 |
| `role` | varchar(12) | `owner` / `member` |
| `joined_at` | datetime(3) | 加入时间 |

家庭人数上限 8 人：加入时用 `SELECT ... FOR UPDATE` 锁家庭行后统计成员数，避免并发超员。

### records

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `family_id` | bigint | 外键 → `families.id`，级联删除 |
| `type` | varchar(10) | `feed` / `diaper` / `temp` |
| `recorded_at` | datetime(3) | 发生时间（UTC） |
| `date_key` | char(10) | 北京时间日期 `YYYY-MM-DD`，用于按天聚合 |
| `feed_type` / `side` / `amount` / `duration` | - | 喂养：方式（`breast` / `bottle` / `formula`）、侧别、奶量 ml、时长 min |
| `diaper_type` / `poop_color` | - | 尿布：类型、便便颜色 |
| `temperature` / `temp_method` | - | 体温 ℃、测量方式 |
| `note` | varchar(60) | 备注 |
| `created_by` / `created_by_name` | varchar | 记录人 openid、昵称 |
| `created_at` / `updated_at` / `updated_by` | - | 写入 / 修改信息 |

索引：`(family_id, date_key, recorded_at)`、`(family_id, recorded_at)`、`(family_id, created_by, created_at)`。

## 云端接口

请求 `POST /api`（云托管）或 `wx.cloud.callFunction({ name: 'api' })`（云开发），参数 `{ scope, action, ...payload }`，返回 `{ code: 0, data }` 或 `{ code, message }`。

| scope | action | 说明 |
| --- | --- | --- |
| `login` | `init` | 建档并返回用户 + 当前家庭 |
| `login` | `updateProfile` | 更新昵称 / 头像 |
| `family` | `create` | 创建家庭 |
| `family` | `get` | 获取当前家庭 |
| `family` | `update` | 修改家庭 / 宝宝资料 |
| `family` | `invite` | 生成或刷新邀请码 |
| `family` | `join` | 通过邀请码加入 |
| `family` | `removeMember` | 移除成员（创建者） |
| `family` | `leave` | 退出 / 解散家庭 |
| `record` | `add` / `list` / `update` / `remove` | 记录增删改查 |
| `stats` | `summary` | 指定日概况 |
| `stats` | `range` | 近 N 天报表 |

## 安全设计

1. **身份不可伪造**：云托管由平台注入 `X-WX-OPENID`，客户端提交的任何用户标识都不被信任；关闭公网访问后外部请求无法携带该请求头，服务端对缺少该头的请求直接返回 401。云函数方案则使用 `cloud.getWXContext().OPENID`。
2. **SQL 注入防护**：所有 SQL 使用 `?` 占位符参数化，动态片段（表名、排序）均为代码内常量，不拼接用户输入。
3. **家庭级隔离**：每条记录读写前都先校验调用者是否属于目标家庭，跨家庭查询返回空或 403。
4. **最小权限**：仅创建者可移除成员、解散家庭；记录的创建者或家庭创建者可删除记录。
5. **邀请码**：6~8 位随机字符（去除易混淆字符），72 小时过期，重新生成即作废旧码；加入使用事务 + 行锁，避免并发超员与重复加入。
6. **输入校验**：类型白名单、长度截断、数值范围（体温 34~43℃、奶量 ≤ 500ml、时长 ≤ 120min）、时间范围（不可晚于当前、最多补录 30 天）。
7. **频率限制**：单用户每秒 / 每分钟请求数限流（进程内滑动窗口），单用户每 24 小时最多写入 300 条记录。
8. **数据库封闭**：MySQL 仅内网可达、公网访问关闭；云开发方案下集合规则禁止客户端直连。`sitemap.json` 禁止页面被微信索引。
9. **隐私**：不采集手机号等敏感信息；解散家庭时外键级联删除该家庭全部记录。
10. **输出脱敏**：接口只返回必要字段，非创建者的成员看不到邀请码。

## 设计说明

- **色彩**：奶油米白背景 `#FBF7F2` + 薄荷绿 `#4FA98A` 主色 + 蜜桃橙 `#F2A65A` 点缀，贴合母婴场景的温和感。
- **结构**：底部 4 个 Tab（今日 / 记录 / 报表 / 我的），记录入口在首页做成四个大按钮，减少操作层级；「记一笔」使用底部弹层，单手可达。
- **报表口径**：喂养次数含亲喂、瓶喂和奶粉；总奶量统计瓶喂与奶粉；尿布「混合」同时计入小便与大便；平均喂养间隔只统计 12 小时以内的相邻间隔，避免夜间长觉拉高均值。
- **时区**：数据库统一存 UTC，`date_key` 按北京时间（UTC+8）计算，保证凌晨记录不会算到前一天。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 云托管控制台提示需要认证 / 企业主体 | 走方案 B 云开发，或完成认证后再切回云托管 |
| 提示「无法识别用户身份」 | 确认服务已关闭公网访问、通过 `wx.cloud.callContainer` 调用；本地调试需 `ALLOW_DEV_OPENID=1` |
| 提示「数据库连接失败」 | 检查 `MYSQL_*` 环境变量、MySQL 实例状态与内网访问是否开启 |
| 提示「数据库尚未初始化」 | 执行服务仓库的 `sql/schema.sql` 建表 |
| 云函数调用失败 | 确认 `cloudfunctions/api` 已「上传并部署：云端安装依赖」，且 `config.backend` 为 `cloud` |
| 头像不显示 | 云开发存储权限改为「所有用户可读，仅创建者可写」 |
| 日期跨天不对 | 服务端按北京时间（UTC+8）计算 `dateKey`，请确保设备时区正确 |
| 首次进入没看到欢迎页 | 开发者工具「清除缓存」或删除 `onboarded` 本地存储后可重新体验 |

## 说明

本项目为开箱即用的工程模板，尚未在真实 AppID 环境下联调（当前环境无微信开发者工具）。按上述步骤配置 AppID、云托管服务与 MySQL 后即可运行。记录与提示信息仅供参考，不能替代医生诊断。
