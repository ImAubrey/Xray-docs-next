import type { DefaultTheme } from "vitepress"

export const nav: DefaultTheme.Config["nav"] = [
  { text: "Homepage", link: "/en/" },
  {
    text: "Configuration Guide",
    items: [
      { text: "Feature Details", link: "/en/config/features/" },
      { text: "Basic Configuration", link: "/en/config/" },
      { text: "Three-component server design", link: "/en/document/level-2/three-stage-relay.md" },
      { text: "Inbound Protocols", link: "/en/config/inbounds/" },
      { text: "Outbound Protocols", link: "/en/config/outbounds/" },
      { text: "Transports", link: "/en/config/transports/" }
    ]
  },
  {
    text: "Usage Guide",
    items: [
      { text: "Quick Start", link: "/en/document/" },
      {
        text: "Absolute Beginner's Plain Guide",
        link: "/en/document/level-0/"
      },
      { text: "Beginner Skills", link: "/en/document/level-1/" },
      { text: "Advanced Skills", link: "/en/document/level-2/" }
    ]
  },
  { text: "Developer Guide", link: "/en/development/" },
  {
    text: "About",
    items: [
      { text: "About Acore", link: "/en/about/acore.md" },
      { text: "Migrating from Xray-core", link: "/en/about/migrate.md" },
      { text: "Releases", link: "/en/about/news.md" },
      {
        text: "Issues",
        link: "https://github.com/ImAubrey/Xray-docs-next/issues"
      }
    ]
  }
]
