// @ts-check
import { themes as prismThemes } from "prism-react-renderer";

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: "CodeSarthi Docs",
  tagline: "Developer productivity platform — documentation",
  favicon: "img/favicon.ico",

  url: "https://docs.codexa.in",
  baseUrl: "/",

  organizationName: "codexa",
  projectName: "codexa-docs",

  onBrokenLinks: "warn",

  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },

  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: "warn",
    },
  },

  themes: ["@docusaurus/theme-mermaid"],

  presets: [
    [
      "classic",
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          routeBasePath: "/",
          sidebarPath: "./sidebars.js",
          editUrl:
            "https://github.com/codexa/codexa/tree/main/docs-site/",
        },
        blog: false,
        theme: {
          customCss: "./src/css/custom.css",
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      colorMode: {
        defaultMode: "dark",
        disableSwitch: false,
        respectPrefersColorScheme: true,
      },
      navbar: {
        title: "CodeSarthi",
        items: [
          {
            type: "docSidebar",
            sidebarId: "docsSidebar",
            position: "left",
            label: "Docs",
          },
          {
            href: "https://codexa.in",
            label: "App",
            position: "right",
          },
          {
            href: "https://github.com/codexa/codexa",
            label: "GitHub",
            position: "right",
          },
        ],
      },
      footer: {
        style: "dark",
        links: [
          {
            title: "Docs",
            items: [
              { label: "Quickstart", to: "/getting-started/quickstart" },
              { label: "API Reference", to: "/api-reference/overview" },
              { label: "Architecture", to: "/architecture/system-overview" },
            ],
          },
          {
            title: "Product",
            items: [
              { label: "TeamOS", to: "/team-os/create-team-and-project" },
              { label: "DevConnect", to: "/devconnect/connections-and-feed" },
              {
                label: "Interview Arena",
                to: "/interview-arena/build-resume",
              },
            ],
          },
          {
            title: "Community",
            items: [
              { label: "GitHub", href: "https://github.com/codexa/codexa" },
              { label: "Support", href: "https://codexa.in/support" },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} CodeSarthi.`,
      },
      prism: {
        theme: prismThemes.github,
        darkTheme: prismThemes.dracula,
        additionalLanguages: ["bash", "json", "nginx"],
      },
      mermaid: {
        theme: { light: "neutral", dark: "dark" },
      },
    }),
};

export default config;
