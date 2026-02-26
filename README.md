# Project X 的文档网站

## 关于网站

- 本仓库用于构建与发布 [Project X 文档网站](https://xtls.github.io/)。

## 帮助我们改进网站

- 请参照 [改进文档步骤](https://github.com/XTLS/Xray-core/blob/main/CODE_OF_CONDUCT.md)

- 当成功向仓库提交了修改或 PR 被 merge 后，会自动重新构建。只需稍等片刻，就可以在网站上看到修改的最新呈现。

## 本地开发

### 前置依赖

- Node.js（GitHub Actions 使用 Node 22）
- pnpm（本仓库使用 `pnpm@10.26.2`）

### 启动开发服务器

```bash
pnpm install
pnpm run docs:dev
```

### 构建与预览

```bash
pnpm run docs:build
pnpm run docs:preview
```

> 说明：`docs:*` 脚本会生成 `.vitepress/.generated/*`，并为缺失的翻译页面在 `docs/en`、`docs/ru` 下自动创建空白占位文件（用于保证路由存在并在页面顶部展示“翻译提示”）。

## 致谢

- 每一位帮助我们改进文档的朋友！
