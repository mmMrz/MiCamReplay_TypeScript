# MiCam Replay

一个面向小米摄像头 NAS 录像的本地回放工具。它直接读取 `xiaomi_camera_videos` 目录，按设备、月份、日期和小时定位录像，并提供跨片段连续播放、可拖动时间轴和精确时间跳转。

服务默认只监听 `127.0.0.1`，录像不会上传到外部服务。

## 功能

- 浏览本地磁盘、用户目录和 NAS 路径。
- 自动识别 `xiaomi_camera_videos`、包含它的目录，或直接选择的设备目录。
- 按摄像头 MAC 地址、月份、日期和小时浏览录像。
- 月份手风琴与月历选日，有录像的日期显示实际小时数。
- 双 `<video>` 槽位预载当前片段和下一片段，片尾自动接续。
- 自定义时间轴，支持点击、拖动、方向键、Home 和 End。
- 支持 `HH:mm:ss` 和 `YYYY-MM-DD HH:mm:ss` 精确跳转。
- 支持暂停、上一段、下一段、音量、静音、倍速和全屏。
- 展示录像空档、无效文件名和媒体解码诊断。
- 桌面和窄屏自适应布局。
- 本地 JSON 配置，不上传录像内容。

## 技术栈

| 分类 | 技术 | 当前版本 |
| --- | --- | --- |
| 主要语言 | TypeScript | 5.9 |
| 页面标记与样式 | HTML、CSS | 浏览器标准 |
| 前端框架 | React | 19.3 |
| 前端构建工具 | Vite | 7.3 |
| 后端运行时 | Node.js | 20.19+ / 22.12+ |
| 后端 Web 框架 | Fastify | 5.12 |
| 图标 | lucide-react | 0.468 |
| 单元测试 | Vitest | 4.1 |
| 浏览器测试 | Playwright | 1.65 |
| 包管理 | npm | 10+ |

项目没有数据库，也不依赖 ffmpeg。服务端使用 Node.js 原生文件系统 API 读取 NAS，并通过 HTTP Range 将原始 MP4 流式提供给浏览器。

## 环境要求

- Windows 10/11
- Node.js `20.19+` 或 `22.12+`
- npm
- Google Chrome

本项目只保证 Chrome。录像素材可能是 HEVC/H.265，Chrome 能否直接解码取决于 Windows HEVC 解码扩展、GPU 和硬件加速状态。

## 本地开发

```powershell
git clone https://github.com/mmMrz/MiCamReplay_TypeScript.git
cd MiCamReplay_TypeScript
npm install
npm run dev
```

开发地址：

```text
http://127.0.0.1:5173
```

`npm run dev` 会同时启动：

- Vite 前端开发服务器
- Fastify 本地 API 服务

## 生产运行

```powershell
npm install
npm run build
npm start
```

生产地址：

```text
http://127.0.0.1:4173
```

生产构建会将 React 前端输出到 `dist/web`，将 Fastify 服务输出到 `dist/server`。Fastify 同时负责 API、MP4 Range 流式响应和前端静态资源。

## 配置

录像目录可直接在页面中选择。默认配置保存位置：

```text
%APPDATA%\MiCamReplay\config.json
```

如果该位置不可写，应用会自动回退到：

```text
.micam-data/config.json
```

可用环境变量：

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MICAM_REPLAY_HOST` | `127.0.0.1` | 服务监听地址 |
| `MICAM_REPLAY_PORT` | `4173` | 服务监听端口 |
| `MICAM_REPLAY_CONFIG_DIR` | `%APPDATA%\MiCamReplay` | 自定义配置目录 |

## 支持的录像结构

```text
xiaomi_camera_videos/
└── 78DF72155FC9/
    ├── 2026091500/
    │   ├── 00M50S_1789401650.mp4
    │   └── 01M58S_1789401718.mp4
    └── 2026091501/
        └── ...
```

- 设备目录名是摄像头 MAC 地址。
- 小时目录名格式为 `YYYYMMDDHH`。
- 录像文件名格式为 `{MM}M{SS}S_{EPOCH}.mp4`。
- 文件名中的 Unix 时间戳作为时间定位的主要依据。
- 时间展示按 UTC+8 处理。

也可以直接选择包含 `xiaomi_camera_videos` 的上级目录，或直接选择某台设备目录。

## HEVC/H.265

小米摄像头录像可能使用 HEVC/H.265 编码。当前项目已针对 Chrome 验证 2560×1440 的真实 HEVC 素材。

如果页面显示“当前浏览器无法解码 HEVC”，应检查：

1. Chrome 是否启用了硬件加速。
2. Windows 和显卡是否支持 HEVC 解码。
3. `chrome://gpu` 中视频解码是否显示为硬件加速。
4. 必要时是否安装了可用的 HEVC 视频扩展。

项目不会为了兼容不支持的浏览器而实时转码，因为那会显著增加 CPU 占用并破坏“直接读取 NAS”的低延迟目标。

## 分支策略

| 分支 | 用途 |
| --- | --- |
| `master` | 正式发布分支，只接收经过验证的稳定代码 |
| `test` | 测试分支，用于发布前验证 |
| `dev` | 日常开发分支，新功能先进入此分支 |

日常开发在 `dev` 分支进行，测试稳定后合并到 `test`，正式发布时再合并到 `master`。

## 项目结构

```text
src/
├── client/
│   ├── api/          # 前端 API 客户端
│   ├── components/   # 月历、目录浏览器、播放器和时间轴
│   ├── hooks/        # 工作区数据流
│   └── player/       # 双视频播放状态机
├── server/
│   ├── browse/       # 服务端目录浏览
│   ├── config/       # 本地配置持久化
│   ├── library/      # 设备、小时和片段发现
│   └── media/        # HTTP Range 解析
└── shared/           # API 契约、时间、文件名和播放定位
```

## 可用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动前端和后端开发服务 |
| `npm run build` | 构建前端和服务端 |
| `npm start` | 启动生产服务 |
| `npm run typecheck` | 执行 TypeScript 类型检查 |
| `npm test` | 执行 Vitest 单元测试 |
| `npm run check` | 依次执行类型检查、单元测试和生产构建 |
| `npm run e2e` | 使用系统 Chrome 执行 Playwright 测试 |

## 测试

```powershell
npm run typecheck
npm test
npm run build
```

浏览器测试需要一个兼容的真实录像库。未提供测试目录时，E2E 用例会自动跳过：

```powershell
$env:MICAM_REPLAY_TEST_LIBRARY = "D:\path\to\library"
npm run e2e
```

Playwright 使用系统中已安装的 Google Chrome，不需要额外下载浏览器或 ffmpeg。

## 隐私

- 服务默认只监听本机回环地址。
- 不上传录像、缩略图或画面内容。
- 不接入云端索引服务。
- 不在服务端转码或重新封装录像。
- 录像目录始终由用户运行时选择或通过本地配置读取。
