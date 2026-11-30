# 为 Acore 的文档贡献

欢迎你为 Acore 的文档做出贡献，我们感谢每一位贡献者！

## 改进文档

Acore 的文档源文件在 [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next) 仓库的 `docs/` 目录中。中文页面在根目录，英文和俄文页面分别在 `en/`、`ru/` 中。

如果你发现文档出错或与代码行为不一致，可以直接提交改动，也可以 [提交一个 Issue](https://github.com/ImAubrey/Xray-docs-next/issues)。文档中的配置字段、默认值和命令以 [内核仓库](https://github.com/ImAubrey/acore) 的 `go-main/` 代码为准，修改时请对照代码核实。

## 本地运行文档站

以下命令在文档仓库根目录执行。包管理器和锁文件固定为 `pnpm@10.26.2`：

```bash
pnpm install --frozen-lockfile
pnpm run docs:dev
```

`docs:dev` 会先生成 i18n 状态和贡献者数据，再启动 VitePress 开发服务器。构建和预览使用：

```bash
pnpm run docs:build
pnpm run docs:preview
```

构建产物位于 `.vitepress/dist`。本项目没有 `pnpm run build` 脚本，请使用 `docs:*` 脚本。

## 提交改动

你可以通过以下步骤提交对文档的改动：

1. 打开 [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next)，点击右上角的 Fork，把仓库 fork 到你自己的 GitHub 账号下。

2. 简单的修改可以直接在 GitHub 网页上完成；<br>
   复杂的修改建议在本地完成，先克隆你 fork 的仓库：

   ```bash
   git clone https://github.com/你的GitHub用户名/Xray-docs-next.git
   cd Xray-docs-next
   ```

3. 基于 main 分支创建新的分支，如：

   ```bash
   git checkout -b your-branch
   ```

4. 在新分支上修改 `docs/` 下的页面。

   注：推荐使用 [prettier](https://prettier.io/docs/install) 格式化，中文排版参考 [中文文案排版指北](https://github.com/sparanoid/chinese-copywriting-guidelines)。

5. 修改完成后，按照上面的方法在本地运行文档站，确认页面能正常构建和显示。

   注：存在格式问题的 PR 可能会被拒绝。

6. 提交修改，并推送到你的仓库：

   ```bash
   git push -u origin your-branch
   ```

7. 在 GitHub 上向 [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next) 发起 Pull Request。

8. 请在 PR 的标题和正文中概述这次新增或修改的内容。

9. 等待回应。

## 发现问题？

如果你发现文档出错，可以改进文档或 [提交一个 Issue](https://github.com/ImAubrey/Xray-docs-next/issues)。
