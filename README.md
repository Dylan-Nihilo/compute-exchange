# 万象硅芯 · 算力撮合平台前端

这是 OmniS 算力撮合平台的 Next.js 前端。访客可以浏览官网，买家和供给方登录后进入各自的工作台，查看算力商品、处理订单或管理资源。业务数据通过同源 API 和独立的 Go 服务读取。

[产品官网](https://omnisline.com) · [算力市场](https://omnisline.com/market) · [后端仓库](https://github.com/omnis-developer/omnis-exchange-api) · [页面与接口对照](docs/api/page-api-map.md)

## 快速开始

准备 Node.js 22 或更高版本、pnpm 10.27.0 和 Docker Compose。先按[后端启动说明](https://github.com/omnis-developer/omnis-exchange-api#快速开始)启动本地 Go 服务，在前端仓库根目录复制配置。

```bash
cp .env.example .env.local
```

在 `.env.local` 填写获授权的 `HEROUI_KEY`，再安装依赖和私有组件。

```bash
pnpm install --frozen-lockfile
pnpm heroui:setup
pnpm dev
```

打开[本机前端](http://localhost:3000)。`pnpm dev` 会先启动本地 Cap 验证码服务，并检查 Cap 与 Go 后端，二者都就绪后才启动 Next.js。访问算力市场和订单等业务页面需要登录。

## 开发与验证

### 数据与界面

开发时，Next.js 将同源 `/api/v1` 请求代理至本机 Go 服务。BFF 路由使用 `AUTH_API_BASE_URL` 访问后端，默认值为 `http://127.0.0.1:8080/api/v1`。调整地址时一并核对代理配置与服务端环境变量。[本地配置示例](.env.example) · [代理配置](next.config.mjs) · [接口文档](docs/api/README.md)

页面基于 Next.js 15 App Router、React 19、严格模式 TypeScript、Tailwind CSS 4 和 HeroUI。TanStack Query 管理服务端数据，Zustand 管理客户端状态。HTTP 客户端使用 Fetch 和 Zod 处理凭证、超时、错误与响应校验，金额和日期通过 `Intl` 格式化，数字动效使用 Number Flow。

`pnpm heroui:setup` 读取本机 `.env.local` 或 CI Secret 中的 `HEROUI_KEY`，安装完整的 `@heroui-pro/react` 并检查样式。请将凭据保留在环境配置中。[组件安装脚本](scripts/heroui/setup-pro.mjs)

### 质量检查

在仓库根目录执行一条命令，依次运行 TypeScript 检查、ESLint、Node 测试和生产构建。

```bash
pnpm check
```

## 项目文档

- 官网、工作台和 BFF 路由位于 `src/app`。数据客户端和配置校验位于 `src/lib`。[页面路由](src/app) · [BFF 路由](src/app/api) · [HTTP 客户端](src/lib/api) · [配置校验](src/lib/config)
- 金额、数字和日期共用格式化工具，服务端数据的刷新策略由查询客户端管理。[格式化工具](src/lib/format) · [查询配置](src/lib/query)
- 发布工作流构建镜像并部署到 `DEPLOY_HOST`，`PUBLIC_SITE_URL` 指向对外站点。[协作指引](AGENTS.md) · [发布工作流](.github/workflows/ci.yml)
