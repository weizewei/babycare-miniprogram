# 宝宝手账 · 新生儿照护记录小程序

一个用于记录新生儿 **喂养 / 排尿排便 / 体温** 的微信小程序，支持家庭成员共同记录、当日概况和趋势报表。前端为原生小程序，后端基于 **微信云开发**（云函数 + 云数据库 + 云存储），无需自建服务器。

## 功能

- **快速记录**：喂养（亲喂 / 瓶喂、侧别、时长、奶量）、尿布（小便 / 大便 / 混合、颜色）、体温（测量方式、0.1℃ 精度），支持补录 30 天内任意时间与备注。
- **今日概况**：今日喂养次数、奶量、尿布次数、最近体温、距上次喂养多久，以及按时间倒序的记录时间线。
- **数据报表**：近 7 / 14 / 30 天的每日趋势（喂养次数 / 奶量 / 尿布次数）、喂养构成、平均喂养间隔、体温平均 / 最高 / 最低。
- **家庭协同**：创建家庭、生成邀请码邀请家人（72 小时有效、最多 8 人）、成员管理与移除、退出或解散家庭。
- **账号**：微信自动登录（openid 识别），首次使用设置头像与昵称。
- **安全**：身份由服务端获取不可伪造、家庭级数据隔离、角色权限、邀请码轮换、输入校验、频率限制、数据库禁止客户端直连。

## 技术架构

```
小程序（原生 WXML/WXSS/JS）
        │  wx.cloud.callFunction
        ▼
云函数 api（单一入口，按 scope 路由）
 ├── modules/login.js     登录建档 / 资料更新
 ├── modules/family.js    家庭创建、加入、成员、邀请
 ├── modules/record.js    记录增删改查
 └── modules/stats.js     今日概况 / 区间报表
        │
        ▼
云数据库 users / families / records    云存储 avatars/
```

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
│   ├── utils/                   # api 封装、日期、常量、记录描述
│   └── images/                  # TabBar 图标
└── cloudfunctions/api/          # 云函数（统一入口）
    ├── index.js                 # 鉴权 + 路由 + 错误兜底
    ├── lib/                     # 数据库、校验、上下文、脱敏输出
    └── modules/                 # 业务模块
```

## 快速开始

### 1. 准备小程序账号

在 [微信公众平台](https://mp.weixin.qq.com/) 注册小程序并获取 **AppID**（云开发不支持测试号 `touristappid`）。

### 2. 导入项目

用微信开发者工具「导入项目」，选择本目录，将 `project.config.json` 中的 `appid` 替换为你自己的 AppID。

### 3. 开通云开发

工具内点击「云开发」→ 开通 → 创建环境（基础版免费额度足够个人使用）。记下环境 ID。

### 4. 配置环境

在 `miniprogram/app.js` 中填写环境 ID：

```js
globalData: {
  env: 'your-env-id', // 留空则使用默认环境
  ...
}
```

### 5. 创建数据库集合

云开发控制台 → 数据库，新建 3 个集合：

| 集合 | 说明 |
| --- | --- |
| `users` | 用户资料 |
| `families` | 家庭与成员 |
| `records` | 所有照护记录 |

**安全规则**：三个集合都设置为「所有用户不可读写」（自定义规则 `{"read": false, "write": false}`）。客户端不直接访问数据库，所有读写都经过云函数校验，云函数使用管理端权限不受此规则限制。

**建议索引**（控制台 → 集合 → 索引管理）：

- `users`：`openid` 唯一索引
- `families`：`inviteCode` 唯一索引、`members.openid` 普通索引
- `records`：`familyId + dateKey`、`familyId + recordedAt`、`createdBy + createdAt` 组合索引

### 6. 部署云函数

右键 `cloudfunctions/api` → **上传并部署：云端安装依赖**。修改后端代码后需重新上传。

### 7. 运行

编译预览。首次进入为欢迎页：设置头像昵称 → 同意隐私说明 → 登录 → 首页「创建 / 加入家庭」→ 开始记录。

邀请家人：家庭页或「我的」→ 生成邀请码 → 家人在「加入家庭」中输入。

### 8. 上线前检查

- 小程序后台 →「设置 → 服务内容声明 → 用户隐私保护指引」：声明头像、昵称的使用。
- 云开发 → 存储 → 权限设置：`所有用户可读，仅创建者可写`（否则其他家庭成员看不到头像）。
- 云函数超时时间默认 3 秒；30 天报表数据量较大时可调到 10 秒。

## 数据模型

### users

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `openid` | string | 微信用户唯一标识（服务端写入） |
| `nickName` | string | 昵称，≤ 20 字 |
| `avatarUrl` | string | 云存储 fileID |
| `createdAt` / `updatedAt` | Date | 时间戳 |

### families

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 家庭名称 |
| `babyName` | string | 宝宝昵称 |
| `babyBirthday` | string | `YYYY-MM-DD` |
| `babyGender` | string | `boy` / `girl` / `''` |
| `ownerOpenid` | string | 创建者 |
| `members` | array | `{ openid, nickName, avatarUrl, role, joinedAt }`，≤ 8 人 |
| `inviteCode` | string | 6~8 位邀请码，仅一个有效 |
| `inviteExpiresAt` | Date | 邀请码过期时间（72 小时） |

### records

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `familyId` | string | 所属家庭 |
| `type` | string | `feed` / `diaper` / `temp` |
| `recordedAt` | Date | 发生时间 |
| `dateKey` | string | 北京时间日期 `YYYY-MM-DD`，用于按天聚合 |
| `feedType` / `side` / `amount` / `duration` | - | 喂养：方式、侧别、奶量 ml、时长 min |
| `diaperType` / `poopColor` | - | 尿布：类型、便便颜色 |
| `temperature` / `tempMethod` | - | 体温 ℃、测量方式 |
| `note` | string | 备注，≤ 60 字 |
| `createdBy` / `createdByName` | string | 记录人 |
| `createdAt` / `updatedAt` | Date | 写入时间 |

## 云端接口

所有请求通过云函数 `api`，参数 `{ scope, action, ...payload }`，返回 `{ code: 0, data }` 或 `{ code, message }`。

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

1. **身份不可伪造**：云函数通过 `cloud.getWXContext().OPENID` 获取身份，客户端提交的任何用户标识都不被信任。
2. **家庭级隔离**：每条记录读写前都先校验调用者是否属于目标家庭，跨家庭查询返回空或 403。
3. **最小权限**：仅创建者可移除成员、解散家庭；记录的创建者或家庭创建者可删除记录。
4. **邀请码**：6~8 位随机字符（去除易混淆字符），72 小时过期，重新生成即作废旧码；加入使用数据库事务，避免并发超员与重复加入。
5. **输入校验**：类型白名单、长度截断、数值范围（体温 34~43℃、奶量 ≤ 500ml、时长 ≤ 120min）、时间范围（不可晚于当前、最多补录 30 天）。
6. **频率限制**：单用户每 24 小时最多写入 300 条记录，防止脚本刷数据。
7. **数据库封闭**：集合安全规则禁止客户端直接读写，只能通过云函数；`sitemap.json` 禁止页面被微信索引。
8. **隐私**：不采集手机号等敏感信息；解散家庭时级联删除该家庭全部记录。
9. **输出脱敏**：接口只返回必要字段，非创建者的成员看不到邀请码。

## 设计说明

- **色彩**：奶油米白背景 `#FBF7F2` + 薄荷绿 `#4FA98A` 主色 + 蜜桃橙 `#F2A65A` 点缀，贴合母婴场景的温和感。
- **结构**：底部 4 个 Tab（今日 / 记录 / 报表 / 我的），记录入口在首页做成四个大按钮，减少操作层级；「记一笔」使用底部弹层，单手可达。
- **报表口径**：喂养次数含亲喂与瓶喂；总奶量只统计瓶喂；尿布「混合」同时计入小便与大便；平均喂养间隔只统计 12 小时以内的相邻间隔，避免夜间长觉拉高均值。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 提示「云数据库尚未初始化」 | 按第 5 步创建 `users` / `families` / `records` 三个集合 |
| 调用云函数失败 | 确认 `cloudfunctions/api` 已「上传并部署：云端安装依赖」 |
| 头像不显示 | 云存储权限改为「所有用户可读，仅创建者可写」 |
| 日期跨天不对 | 服务端按北京时间（UTC+8）计算 `dateKey`，请确保设备时区正确 |
| 首次进入没看到欢迎页 | 清除「清除缓存」或删除 `onboarded` 本地存储后可重新体验 |

## 说明

本项目为开箱即用的工程模板，尚未在真实 AppID 环境下联调（当前环境无微信开发者工具）。按上述步骤配置 AppID 与云环境后即可运行。记录与提示信息仅供参考，不能替代医生诊断。
