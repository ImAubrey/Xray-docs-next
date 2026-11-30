import type { DefaultTheme } from "vitepress"

export const nav: DefaultTheme.Config["nav"] = [
  { text: "Главная", link: "/ru/" },
  {
    text: "Описание функций",
    items: [
      { text: "Обзор", link: "/ru/config/features/" },
      { text: "Базовая конфигурация", link: "/ru/config/" },
      { text: "Сервер из трёх компонентов", link: "/ru/document/level-2/three-stage-relay.md" },
      { text: "Входящие подключения", link: "/ru/config/inbounds/" },
      { text: "Исходящие подключения", link: "/ru/config/outbounds/" },
      { text: "Транспортный уровень", link: "/ru/config/transports/" }
    ]
  },
  {
    text: "Руководство по использованию",
    items: [
      { text: "Быстрый старт", link: "/ru/document/" },
      {
        text: "Простыми словами",
        link: "/ru/document/level-0/"
      },
      { text: "Базовые навыки", link: "/ru/document/level-1/" },
      { text: "Продвинутые навыки", link: "/ru/document/level-2/" }
    ]
  },
  { text: "Руководство разработчика", link: "/ru/development/" },
  {
    text: "О проекте",
    items: [
      { text: "Об Acore", link: "/ru/about/acore.md" },
      { text: "Переход с Xray-core", link: "/ru/about/migrate.md" },
      { text: "Выпуски", link: "/ru/about/news.md" },
      {
        text: "Сообщить о проблеме",
        link: "https://github.com/ImAubrey/Xray-docs-next/issues"
      }
    ]
  }
]
