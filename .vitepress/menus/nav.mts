import type { DefaultTheme } from "vitepress"

export const nav: DefaultTheme.Config["nav"] = [
  { text: "首页", link: "/" },
  {
    text: "配置指南",
    items: [
      { text: "特性详解", link: "/config/features/" },
      { text: "基础配置", link: "/config/" },
      { text: "服务端三端分离设计", link: "/document/level-2/three-stage-relay.md" },
      { text: "入站协议", link: "/config/inbounds/" },
      { text: "出站协议", link: "/config/outbounds/" },
      { text: "底层传输", link: "/config/transports/" }
    ]
  },
  {
    text: "使用指南",
    items: [
      { text: "快速入门", link: "/document/" },
      { text: "小小白白话文", link: "/document/level-0/" },
      { text: "入门技巧", link: "/document/level-1/" },
      { text: "进阶技巧", link: "/document/level-2/" }
    ]
  },
  { text: "开发指南", link: "/development/" },
  {
    text: "关于",
    items: [
      { text: "关于 Acore", link: "/about/acore.md" },
      { text: "从 Xray-core 迁移", link: "/about/migrate.md" },
      { text: "发布记录", link: "/about/news.md" },
      {
        text: "问题反馈",
        link: "https://github.com/ImAubrey/Xray-docs-next/issues"
      }
    ]
  }
]
