# Acore 文档站点

## 关于

- 这里是 Acore 的公开文档仓库，使用 [VitePress](https://vitepress.dev/) 构建。可以直接阅读 [Acore 文档首页](docs/index.md)。
- 页面源文件在 `docs/`：简体中文在根目录（以中文为准），`docs/en/`、`docs/ru/` 为英文和俄文镜像。
- 站点配置在 `.vitepress/`：`config.mts`、导航 `menus/nav*.mts`、侧边栏 `menus/sidebar*.mts`、主题 `theme/`。
- 内核源码、发布产物及部分技术参考位于 [ImAubrey/acore](https://github.com/ImAubrey/acore)，需有内核仓库访问权限。
- 文档内容基于 Project X 社区的 Xray 文档修改，根据 CC-BY-SA 4.0 许可协议授权（见 `LICENSE`）。

## 帮助我们改进文档

- 请参照 [改进文档步骤](./CODE_OF_CONDUCT.md)。
- 发现问题可以提交 [Issue](https://github.com/ImAubrey/Xray-docs-next/issues)。

## 本地开发

> 以下命令在本仓库根目录执行。

### 前置依赖

- Node.js（建议使用 22）
- pnpm（本目录在 `package.json` 中固定为 `pnpm@10.26.2`；未全局安装时可用 `npx -y pnpm@10.26.2` 代替下文的 `pnpm`）

### 启动开发服务器

```bash
pnpm install --frozen-lockfile
pnpm run docs:dev
```

`docs:dev` 会先运行文档生成脚本，然后启动 VitePress 开发服务器。

### 构建与预览

```bash
pnpm run docs:build
pnpm run docs:preview
```

`docs:build` 生成静态文件到 `.vitepress/dist`；`docs:preview` 预览最近一次构建结果。项目没有通用的 `pnpm run build` 文档脚本，请使用上述 `docs:*` 命令。

> 说明：`docs:*` 脚本会生成 `.vitepress/.generated/*`（翻译状态与页面贡献者，均来自 `git log`），并为缺失的翻译页面在 `docs/en`、`docs/ru` 下自动创建空白占位文件（用于保证路由存在并在页面顶部展示“翻译提示”）。

## 致谢

- Project X 社区编写的 Xray 文档，本站以其为基础。
- 每一位帮助我们改进文档的朋友！
