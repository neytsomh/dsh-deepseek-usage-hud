# DeepSeek 用量

[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

在 DeepSeek Harness（DSH）里实时查看 DeepSeek 余额、今日和本月的消费与 Token 用量。仪表固定在整个软件最顶端的标题栏靠右，与「应用」「编辑」菜单同一行。

## 界面示例

![仪表显示在 DSH 顶部标题栏右侧](assets/screenshot-window.png)

*完整窗口：仪表与「应用」「编辑」菜单位于同一行，靠右显示。*

![仪表细节：钱包图标、余额、今日、本月、刷新与隐藏按钮](assets/screenshot-titlebar.png)

*仪表细节：钱包图标、余额、今日、本月，以及刷新和隐藏数值按钮。*

## 功能

- **固定位置**：整个软件最顶端的标题栏靠右，位于 Windows 窗口控制按钮左侧；不占用对话区，也不覆盖右侧侧边栏。
- **两种仪表指标**：余额 + 今日/本月金额（默认，对应参考图），或余额 + 今日/本月 Token。
- **明细面板**：点击仪表打开，显示可用余额（充值 + 赠金）、今日/本月的消费、Token、调用次数、累计消费、上次更新时间和平台快捷链接。
- **隐私模式**：点击眼睛按钮隐藏/显示所有数值，包括明细中的金额与 Token；状态保存在本机浏览器。
- **自动刷新**：页面可见时每 60 秒刷新一次；切回窗口且数据超过 60 秒未更新时立即补刷。仪表右侧有独立的刷新按钮，点击后立即刷新，明细面板里也可以手动刷新。
- **登录态复用**：直接使用 DSH 当前登录的 DeepSeek 账号，不需要再粘贴 Platform 令牌。
- **API Key 回退**：没有登录 DSH DeepSeek 账号但配置了 `DEEPSEEK_API_KEY` 时，使用官方 `/user/balance` 仅显示余额。

## 安装

从 GitHub 安装（将 `<profile>` 换为当前 profile，例如 `desktop` 或 `web`）：

```powershell
dsh plugin --profile <profile> add github:neytsomh/dsh-deepseek-usage-hud
```

发布到 npm 后，也可以直接安装包名：

```powershell
dsh plugin --profile <profile> add dsh-deepseek-usage-hud
```

也可以在 DSH 的 **插件** 页面点击 **添加插件**，粘贴 GitHub 地址或 npm 包名安装。本地开发时使用 `link:` 指向源码目录：

```powershell
dsh plugin --profile <profile> add link:<本目录的绝对路径>
```

插件声明支持 DSH `>=0.3.0-rc.4 || >=0.4.0-0`，覆盖 0.3 和 0.4 系列及其预发布版本，不依赖额外 npm 包。

## 使用

1. 启动后仪表默认出现在整个窗口最顶端的标题栏靠右，与「应用」「编辑」菜单同一行、位于窗口控制按钮左侧（`余额 ¥… | 今日 ¥… | 本月 ¥…` 加刷新、眼睛按钮）。
2. 点击仪表文字打开明细面板。
3. 在面板的「显示设置」中：
   - **仪表指标**：`金额` / `Token`。
4. 点击刷新按钮立即重新读取余额和用量；点击眼睛按钮只切换数值显隐，不打开面板。
5. 按 `Esc`、点击面板外区域或右上角关闭按钮可以关闭明细面板。

### 显示位置

- 在 Windows 桌面端，仪表使用系统预留的 40px 标题栏行，固定在最顶部、与菜单齐平，右侧为最小化/最大化/关闭按钮留出空间；它不依赖当前是否打开了会话，在空白新会话、设置页和插件页也会显示。
- 在 macOS 或普通浏览器（没有 Windows 原生标题栏）中，仪表会退回显示在窗口右上角、高度 28px 的悬浮位置。
- 窗口变窄时会先收起「本月」，再收起「今日」；余额、刷新和眼睛按钮始终保留。

## 数据来源

| 数据 | 来源 |
| --- | --- |
| 充值余额、赠金、累计消费 | `GET https://platform.deepseek.com/api/v0/users/get_user_summary` |
| 本月/今日 Token 用量与调用次数 | `GET https://platform.deepseek.com/api/v0/usage/by_api_key/amount?start=&end=&tz=28800` |
| 本月/今日消费 | `GET https://platform.deepseek.com/api/v0/usage/by_api_key/cost?start=&end=&tz=28800` |
| 仅 API Key 时的余额 | `GET https://api.deepseek.com/user/balance` |

- 日期和月份按北京时间（UTC+8）自然日/自然月统计，只汇总落在当天边界内的用量桶。
- `platform.deepseek.com/api/v0/usage/*` 是 Platform 网页使用的私有接口，不是公开 API，可能随平台调整而变化。用量接口不可用时，余额与累计消费仍会显示，明细中会给出提示。
- 平台数据存在统计延迟；每 60 秒刷新只是重新读取一次。

## 隐私与安全

- 仪表通过本机同源、需要 DSH 认证的只读路由 `GET /dsh-deepseek-usage/status` 取数。
- 路由只返回整理后的余额、消费、Token 数、调用次数、可点击的官方链接和错误码，不返回账号令牌、API Key、原始上游响应或账号身份信息。
- 账号令牌由 Host 通过 `ctx.deepseekAccount.getPlatformSession()` 读取，只在 Host 进程内用于请求 DeepSeek 官方域，不写入插件文件，也不会发送到浏览器。
- 插件只向 DeepSeek 官方域名发起查询；不收集、不上传任何数据。
- 隐藏数值只是界面遮罩，不是加密；能访问本机 DSH 文件或会话的人仍可能看到本地数据。

## 已知限制

- 用量统计需要登录 DSH 的 DeepSeek 账号；仅 API Key 只能显示余额。
- 多币种钱包同一时间只展示一个主币种，优先有余额的人民币，其次美元。
- 指标和隐藏状态保存在浏览器 `localStorage`，属于本机浏览器偏好，不同设备不会同步。
- 平台外部链接在浏览器打开；如果浏览器未登录 `platform.deepseek.com`，需要先登录。

## 开发与测试

```powershell
node --check index.js
node --check client.js
node test/usage.test.mjs
node test/client.test.mjs
```

测试覆盖账期边界、余额/用量响应解析、登录账号取数、用量接口失败降级、API Key 回退，以及客户端模块注册和双语文案完整性。测试不会访问真实账号，也不读取本机凭据。

## 许可证

本项目采用 [MIT + No Capture License (MITNC-1.1)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)，版权归 neytsomh 所有。完整条款见 [LICENSE](LICENSE)。

MITNC-1.1 是 source-available 许可证，不是 OSI 开源许可证；它授予 MIT 式的使用、修改、分发和销售权利，同时对特定 Excluded Party 及其 AI 训练/数据抓取行为作出限制。具体以 LICENSE 原文为准。
