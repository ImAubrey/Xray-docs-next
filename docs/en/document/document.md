# Contributing to the Acore Documentation

You are welcome to contribute to the Acore documentation, and we appreciate every contributor!

## Improve the Documentation

The Acore documentation sources are in the `docs/` directory of [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next). Chinese pages are at the root, and English and Russian pages in `en/` and `ru/` respectively.

If you find a mistake in the documentation, or something that does not match the code's behavior, you can submit a change directly or [open an Issue](https://github.com/ImAubrey/Xray-docs-next/issues). Configuration fields, default values, and commands in the documentation follow the code under `go-main/` in the [core repository](https://github.com/ImAubrey/acore); please verify against the code when you make changes.

## Run the Documentation Site Locally

Run the following commands from the documentation repository root. The package manager and lockfile are pinned to `pnpm@10.26.2`:

```bash
pnpm install --frozen-lockfile
pnpm run docs:dev
```

`docs:dev` generates the i18n status and contributor data before starting the VitePress development server. To build and preview the site:

```bash
pnpm run docs:build
pnpm run docs:preview
```

The build output is written to `.vitepress/dist`. This project does not define a `pnpm run build` script; use the `docs:*` scripts.

## Submit Changes

You can submit your changes to the documentation by following these steps:

1. Open [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next) and click **Fork** in the top right corner to fork the repository to your own GitHub account.

2. Simple edits can be made directly on the GitHub website.<br>
   For more complex edits, work locally: first clone your fork:

   ```bash
   git clone https://github.com/your-github-username/Xray-docs-next.git
   cd Xray-docs-next
   ```

3. Create a new branch based on the `main` branch, for example:

   ```bash
   git checkout -b your-branch
   ```

4. Edit the pages under `docs/` on the new branch.

   Note: We recommend formatting with [prettier](https://prettier.io/docs/install) and following the [Google Developer Documentation Style Guide](https://developers.google.com/style) for English text.

5. When you are done, run the documentation site locally as described above and confirm the pages build and display correctly.

   Note: PRs with formatting issues may be rejected.

6. Commit your changes and push them to your repository:

   ```bash
   git push -u origin your-branch
   ```

7. On GitHub, open a Pull Request against [ImAubrey/Xray-docs-next](https://github.com/ImAubrey/Xray-docs-next).

8. Please summarize what this PR adds or changes in its title and body.

9. Wait for a response.

## Found an Issue?

If you find errors in the documentation, you can improve the documentation or [open an Issue](https://github.com/ImAubrey/Xray-docs-next/issues).
