# 浏览器反指纹能力自动化测试平台

一个用于评估浏览器反指纹能力的自动化测试平台，通过控制Puppeteer集群访问目标网站，采集Canvas、WebGL、AudioContext等多种指纹数据，并计算指纹唯一性评分。

## 项目架构

```
┌─────────────────────────────────────────────────────────┐
│                     前端 (React + Ant Design)            │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌─────────┐  │
│  │ 仪表盘  │  │ 指纹扫描 │  │ 历史记录 │  │ 集群监控│  │
│  └─────────┘  └──────────┘  └──────────┘  └─────────┘  │
└────────────────────────────┬────────────────────────────┘
                             │ HTTP API
                             ▼
┌─────────────────────────────────────────────────────────┐
│                   后端 (Express + TypeScript)           │
│  ┌───────────────────────────────────────────────────┐  │
│  │                    API 路由层                       │  │
│  │  /api/fingerprint/*  |  /api/cluster/*             │  │
│  └───────────────────┬───────────────────────────────┘  │
│                      │                                  │
│  ┌───────────────────▼───────────────────────────────┐  │
│  │                服务容器 / 业务逻辑                  │  │
│  │  ┌──────────────┐  ┌────────────────┐            │  │
│  │  │ 爬虫控制器   │  │ 指纹评分引擎   │            │  │
│  │  └──────────────┘  └────────────────┘            │  │
│  └───────────────────┬───────────────────────────────┘  │
│                      │                                  │
│  ┌───────────────────▼───────────────────────────────┐  │
│  │              Puppeteer 浏览器集群                   │  │
│  │  Worker 1 | Worker 2 | Worker 3 | ...             │  │
│  └───────────────────┬───────────────────────────────┘  │
│                      │                                  │
│  ┌───────────────────▼───────────────────────────────┐  │
│  │              指纹采集脚本 (浏览器端执行)              │  │
│  │  Canvas | WebGL | Audio | Navigator | ...         │  │
│  └───────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   JSON 数据库    │
                    │  fingerprints.json
                    └──────────────────┘
```

## 功能特性

### 🎯 指纹采集
- **Canvas 指纹**: 绘制特定图形并计算渲染哈希
- **WebGL 指纹**: 采集GPU供应商、渲染器、扩展信息
- **Audio 指纹**: 音频上下文采样率、波形数据分析
- **Navigator 信息**: User-Agent、平台、语言、CPU核心数、内存等
- **Plugins 指纹**: 浏览器插件列表和MIME类型
- **Screen 指纹**: 分辨率、颜色深度、设备像素比
- **Fonts 指纹**: 已安装字体列表检测
- **WebRTC 指纹**: IP地址泄露检测
- **时区/存储**: 时区信息、存储API支持检测

### 📊 评分系统
- 多维度加权评分算法
- 指纹唯一性计算
- 信息熵分析
- 风险等级评估（极低/低/中/高/极高）

### 🤖 集群管理
- 基于 `puppeteer-cluster` 的浏览器池
- 可配置的并发数
- 自动重试机制
- 实时状态监控
- 任务队列管理

### 🖥️ 前端可视化
- 仪表盘总览
- 单次/批量扫描
- 详细指纹数据展示
- 雷达图/柱状图/饼图可视化
- 历史记录管理

## 快速开始

### 环境要求
- Node.js >= 16.x
- npm >= 8.x

### 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 启动服务

**后端服务 (端口 3001):**
```bash
cd backend
npm run dev
```

**前端服务 (端口 3000):**
```bash
cd frontend
npm run dev
```

### 访问应用
打开浏览器访问: http://localhost:3000

## API 接口

### 指纹相关

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/fingerprint/scan` | 单次扫描 |
| POST | `/api/fingerprint/batch-scan` | 批量扫描 |
| GET | `/api/fingerprint/records` | 获取记录列表 |
| GET | `/api/fingerprint/records/latest` | 获取最新记录 |
| GET | `/api/fingerprint/records/:id` | 获取单条记录 |
| DELETE | `/api/fingerprint/records/:id` | 删除记录 |
| GET | `/api/fingerprint/stats` | 获取统计数据 |
| GET | `/api/fingerprint/compare/:id1/:id2` | 比较两条记录 |

### 集群相关

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/cluster/status` | 获取集群状态 |
| GET | `/api/cluster/tasks` | 获取任务列表 |
| GET | `/api/cluster/tasks/:id` | 获取任务详情 |
| POST | `/api/cluster/tasks/:id/cancel` | 取消任务 |
| POST | `/api/cluster/tasks/clear` | 清除已完成任务 |

### 健康检查

```bash
GET /api/health
```

## 配置说明

### 后端环境变量 (`backend/.env`)

```
PORT=3001                    # 服务端口
CLUSTER_SIZE=3               # 浏览器集群大小
HEADLESS=true                # 是否无头模式
DEFAULT_TIMEOUT=30000        # 默认超时时间(ms)
DATA_DIR=./data              # 数据存储目录
LOG_LEVEL=info               # 日志级别
```

### 浏览器配置选项

扫描时可自定义浏览器配置：

```javascript
{
  userAgent: 'Mozilla/5.0...',      // 自定义UA
  viewport: { width: 1920, height: 1080 },  // 视口大小
  deviceScaleFactor: 1,            // 设备像素比
  locale: 'zh-CN',                  // 语言区域
  timezoneId: 'Asia/Shanghai'      // 时区
}
```

## 项目结构

```
o77/
├── backend/
│   ├── src/
│   │   ├── cluster/           # 浏览器集群管理
│   │   │   └── BrowserCluster.ts
│   │   ├── crawler/           # 爬虫控制器
│   │   │   └── CrawlerController.ts
│   │   ├── core/              # 核心服务
│   │   │   └── ServiceContainer.ts
│   │   ├── fingerprint/       # 指纹相关
│   │   │   ├── collector.ts   # 采集脚本
│   │   │   └── scoring.ts     # 评分算法
│   │   ├── routes/            # API路由
│   │   │   ├── fingerprint.ts
│   │   │   └── cluster.ts
│   │   ├── storage/           # 数据存储
│   │   │   └── Database.ts
│   │   ├── types/             # 类型定义
│   │   │   └── fingerprint.ts
│   │   └── index.ts           # 入口文件
│   ├── package.json
│   ├── tsconfig.json
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── components/        # 组件
│   │   │   └── FingerprintDisplay.tsx
│   │   ├── pages/             # 页面
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Scan.tsx
│   │   │   ├── History.tsx
│   │   │   ├── Cluster.tsx
│   │   │   └── Detail.tsx
│   │   ├── services/          # API服务
│   │   │   └── api.ts
│   │   ├── types/             # 类型定义
│   │   │   └── index.ts
│   │   ├── utils/             # 工具函数
│   │   │   └── index.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
└── README.md
```

## 评分算法说明

指纹评分基于多个维度，各维度权重如下：

| 维度 | 权重 | 说明 |
|------|------|------|
| Canvas | 20% | Canvas渲染差异是最强的识别特征 |
| WebGL | 18% | GPU信息具有很高的唯一性 |
| Navigator | 15% | UA、平台等基础信息组合 |
| Audio | 12% | 音频处理硬件差异 |
| Plugins | 10% | 插件组合具有唯一性 |
| Screen | 10% | 显示设置组合 |
| Fonts | 10% | 已安装字体列表 |
| WebRTC | 5% | IP泄露检测 |

评分范围：
- **0-40**: 极低风险，指纹特征不明显
- **40-60**: 低风险，指纹特征较少
- **60-75**: 中等风险，具有可识别性
- **75-90**: 高风险，指纹特征明显
- **90-100**: 极高风险，指纹非常独特

## 反指纹检测说明

本平台可用于检测以下反指纹技术的效果：

1. **Canvas 随机化**: 检测Canvas渲染是否被修改
2. **WebGL 屏蔽**: 检测WebGL信息是否被修改或隐藏
3. **UA 伪装**: 检测User-Agent是否与其他指纹特征一致
4. **字体限制**: 检测可检测字体数量是否被限制
5. **WebRTC 禁用**: 检测WebRTC是否被禁用
6. **时区伪造**: 检测时区设置是否合理

## 注意事项

1. 首次启动会下载Chromium浏览器，可能需要较长时间
2. 建议在Linux服务器上运行时安装必要的系统依赖
3. 集群大小建议根据服务器内存配置调整（每个浏览器约需100MB内存）
4. 请勿用于非法用途，仅用于安全测试研究

## License

MIT
