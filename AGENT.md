# AGENT.md — JustAsk 开发指引（给 AI Agent）

本文件是 AI 在本仓库做开发时的首要上下文。**动手前先读这里**，避免臆测架构。

## 1. 项目是什么

JustAsk 是本地运行的「AI ↔ 人工提问与决策归档工作台」：

- **Web UI**（React 19 + Vite）：树状浏览 工作域 → 话题组 → 问题条目，用 6 种题型作答，Gruvbox Dark 主题。
- **Express Server**（端口默认 4318）：REST API + SSE 推送，同时承担静态前端托管。
- **MCP Server**（stdio）：AI 通过 `ask_question` / `ask_follow_up` / `get_question` 等工具发起与查阅提问。
- **CLI**：脚本或另一个 Agent 用命令行读写归档（模拟作答、批量查询）。
- **存储**：纯 JSON 文件，人机可读、可 Git diff。核心设计约束是「无数据库」。

## 2. 常用命令

```powershell
npm install          # 安装依赖
npm run dev          # 前端 Vite(5173) + 后端 tsx watch(4318) 并行热更新
npm run build        # 先 build:web（Vite → dist/web）再 build:server（tsc → dist/server）
npm start            # 运行已构建的服务
npm run typecheck    # 双 tsconfig 全量类型检查（提交前必跑）
npm run mcp:dev      # 以 tsx 直接跑 MCP（改完 MCP 工具时联调）
npm run cli:dev -- --help
```

MCP / CLI 的入口都指向 `dist/`，所以**改了 `src/` 后必须 `npm run build:server`** 才能被外部 MCP 客户端用上新逻辑。

## 3. 目录与职责

```
src/
  shared/      types.ts（全部数据契约）、theme.ts（主题预设）
  core/        paths.ts 路径解析 / config.ts 设置与主题读写 /
               store.ts 全部 JSON 归档读写（唯一的持久层）/ seed.ts 空库示例数据 /
               explorer.ts 资源管理器定位
  server/      index.ts Express 路由 + SSE + 静态托管
  mcp/         index.ts MCP 工具定义（zod schema）
  cli/         index.ts 命令分发（parseArgs，输出统一 JSON）
  web/         api.ts 前端请求封装 / App.tsx 顶层状态 / components/*
data/workspaces/<workspaceId>/<groupId>/<questionId>.json   归档数据（运行时产物，已 gitignore）
config/settings.json, config/theme.json                     运行时被 UI 改写（已 gitignore）
dist/                                                        构建产物（已 gitignore）
```

`data/` 不入库：它是 `getDataDir()` 的默认位置，装着用户真实提问归档；示例数据由 `seedIfEmpty()` 在空库时自动重建，因此仓库里不需要任何 `data/` 文件。

## 4. 必须遵守的架构约定

1. **持久层只有一个**：任何读写归档的逻辑都走 `src/core/store.ts` 的 `JustAskStore`。server / mcp / cli 三个入口都是薄壳，只做参数转换和错误包装，不要在入口层直接 `fs.writeFile` 归档文件。
2. **写文件必须原子**：用 `writeJsonAtomic()`（写 `.tmp` 再 `rename`）。目录用 `ensureDir()`。
3. **路径必须校验**：拼接路径前调用 `assertSafeSegment()`（阻止 `..`、`/`、`\`、`\0`），防止目录穿越。新增任何接受 id 的入口都要经过它。
4. **契约在 `src/shared/types.ts`**：改数据结构先改这里，再改 store，再改三个入口，最后改前端。`schemaVersion: 1` 目前不做迁移，破坏性变更需同步 seed 与示例数据。
5. **入口处 JSON 返回统一形状**：成功 `{ ok: true, data: ... }`（MCP/CLI 直接返回裸对象亦可，但同一入口内保持一致），失败 `{ ok: false, error: string }`。`server/index.ts` 的 `handleError` 按错误文案映射 400/404/500，错误信息里带 "not found" / "cannot be empty" 是有语义的，改动措辞会改 HTTP 状态码。
6. **SSE 广播**：任何写操作成功后调用 `broadcast('store:changed', {...})`，否则前端不会刷新。另有 `fs.watch` 兜底（监听 `data/` 变化），MCP/CLI 写入也能触发。
7. **ID 生成规则**：`safeId()` 小写化、去符号、保留中日韩字符、最多 48 字符；问题 ID 形如 `20261212-标题` 或显式传入。`uniqueId()` 负责重名加后缀。改规则会重排现有文件名，慎动。
8. **状态是推导的**：`computeStatus()` 由「是否存在未作答轮次」推出 `pending/answered`，只有 `archived` 是显式持久化的。不要直接把 `pending` 写进文件。
9. **路径解析**：`getProjectRoot()` 从 `__dirname` 向上找 `package.json` 且 `name === 'justask'`，同时支持 `JUSTASK_HOME` / `JUSTASK_DATA_DIR` / `JUSTASK_PORT` 环境变量。src 与 dist 都要能工作，别写死相对路径。
10. **前端路径别名** `@shared/*` → `src/shared/*`（见 `vite.config.ts` 与 `tsconfig.json` 的 `paths`），双份配置必须同步。

## 5. 双 tsconfig 规则

- `tsconfig.json`：前端（web + shared），`noEmit`、`jsx: react-jsx`、`moduleResolution: bundler`。
- `tsconfig.server.json`：后端（shared + core + server + mcp + cli），`module/moduleResolution: NodeNext`，**相对导入必须带 `.js` 后缀**（源码里写 `.js` 指向 `.ts`，这是 NodeNext 的解析要求）。新增后端文件漏写后缀会 typecheck 失败。
- 新增后端目录时，记得把它加进 `tsconfig.server.json` 的 `include`。

## 6. 常见改动路径

| 想做的事 | 改哪里 |
| --- | --- |
| 新增一种题型 | `shared/types.ts` 的 `QuestionItemType` → `web/components/AnswerWidget.tsx` 渲染与取值 → `mcp/index.ts` 的 zod enum → `SKILL.md` 值格式说明 |
| 新增 API 接口 | `server/index.ts` 加路由 + `web/api.ts` 加方法 → broadcast |
| 新增 MCP 工具 | `mcp/index.ts` 的 `server.tool(...)`，参数用 zod 描述（描述文案是给 AI 看的，要写清楚） |
| 新增 CLI 命令 | `cli/index.ts` switch 分支 + `printHelp()` + `SKILL.md` |
| 调主题/配色 | `shared/theme.ts` 预设 + `web/styles.css` 的 CSS 变量消费；主题变量通过 `applyThemeToDocument` 写到 `:root` |
| 改种子示例 | `core/seed.ts`（仅在归档为空时执行） |

## 7. 验证清单（提交前）

```powershell
npm run typecheck
npm run build
```

手工验证建议：`npm run dev` 打开 http://127.0.0.1:4318 ，用 UI 建题/作答；改 MCP 后用客户端连 `dist/server/mcp/index.js` 调一次；改 CLI 后跑一次 `tree` / `list`。

## 8. 边界与禁忌

- 不要引入数据库、ORM 或前端状态管理库；项目刻意保持「JSON + React state + SSE」的极简结构。
- 不要动 `data/` 下已有归档文件的格式或文件名（除了本次功能显式要求）。
- 不要把 `node_modules`、`dist`、`data`、`.negative`、`config/settings.json`、`config/theme.json` 加回版本控制。
- `.negative/` 是本机 AI 工具的会话/记忆目录，与产品无关。
- 服务只监听 `127.0.0.1`（`app.listen(port, '127.0.0.1')`），不要改成 `0.0.0.0`。
- `/api/reveal` 有白名单校验（只允许项目内路径），改动时不要放宽。
