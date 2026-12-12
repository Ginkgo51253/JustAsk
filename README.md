# JustAsk

面向 AI 辅助开发的持久化提问、人工审阅与 JSON 决策归档工作台。

- **Web 前端界面**：默认 Gruvbox Dark 配色（由 `config/theme.json` + CSS 变量驱动），支持工作域 → 话题组 → 问题条目树状管理、右键菜单重命名 / 在资源管理器打开、独立浮窗设置面板（参考 `G:\_AI\Negative` 左 Tab 右页面风格）。
- **MCP 服务**：AI 可直接发起单题或多题批次提问、在同一问题下追加追问、查阅工作域与历史 JSON 回答，并支持可选阻塞等待人工提交。
- **CLI 工具**：覆盖关键查询、创建、追问、作答与定位操作，便于另一个 AI Agent 或脚本直接模拟用户作答并记录。
- **纯 JSON 文件归档**：所有提问与回答保存在 `data/workspaces/<workspace>/<group>/<question>.json`，人机皆可读、可做 Git diff。

## 支持的题型

1. `boolean` — 布尔型（勾 / 叉）
2. `single` — 单选型（卡片选项，支持推荐标签与“其他”自定义输入）
3. `multi` — 多选型（复选卡片，支持“其他”自定义输入）
4. `text` — 用户输入型（单行 / 多行）
5. `scale` — 评分型（数字区间选择 + 两端标签）
6. `ranking` — 排序型（上下调整优先级）

## 快速启动

```bash
# 安装依赖
npm install

# 构建前端与后端/MCP/CLI
npm run build

# 启动服务（默认 http://127.0.0.1:4318）
npm start
```

开发模式（前后端热更新）：

```bash
npm run dev
```

## MCP 配置示例

在 Cursor / Claude Desktop / Antigravity / VS Code 的 MCP 配置中添加：

```json
{
  "mcpServers": {
    "justask": {
      "command": "node",
      "args": ["G:\\_AI\\JustAsk\\dist\\server\\mcp\\index.js"]
    }
  }
}
```

## CLI 常用命令

```bash
# 查看所有待答问题
node dist/server/cli/index.js list --status pending

# 读取某个问题的完整 JSON 归档
node dist/server/cli/index.js get demo-all-types

# 模拟人工 / 另一个 Agent 作答
node dist/server/cli/index.js answer demo-theme-followup --round r2 --answers "[{\"itemId\":\"allow_live_json_edit\",\"value\":true}]" --note "通过 CLI 确认" --actor "HelperAgent"

# 在 Windows 资源管理器中打开并选中该问题 JSON 文件
node dist/server/cli/index.js open demo-all-types
```
