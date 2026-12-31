import type { ChangelogReleaseTranslation } from '../types';

export const CHANGELOG_TRANSLATIONS_EN_US: Readonly<Record<string, ChangelogReleaseTranslation>> = {
  '2.1.1': {
    summary: [
      'Fixed run-manager streaming backpressure frame drops, achieved full React Compiler ESLint compatibility, and added regression tests & static guards.',
    ],
  },
  '2.1.0': {
    summary: [
      'Added zero-dependency dot-matrix chart and 28-icon kits, upgraded dynamic dot skeletons and wave sweeps, and redesigned the agent docs (28 distributable modules).',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Zero-dependency dot-matrix charts (ui-charts)',
            text: 'Added vertical brushed bar charts, horizontal rankings, stacked multi-series bars, and hex wave skeletons adapting to all 4 theme states.',
          },
          {
            lead: 'Zero-dependency dot-matrix icons (ui-icons)',
            text: 'Shipped 28 curated 24×24 SVG dot icons with Lucide-style named exports, adjustable dot density, and SVG string serialization.',
          },
          {
            lead: 'Dynamic skeletons & wipe transitions',
            text: 'Enabled scroll-aware dynamic page skeletons, aligned wave sweeps with bloom variants, configurable dotStep, and flash-free route wipes.',
          },
          {
            lead: 'Redesigned AI Assistant & 11-Addon docs',
            text: 'Added interactive chart/icon labs and custom logo color picker, plus compact tabbed AI Assistant and 11-addon filterable workbench pages.',
          },
        ],
      },
    ],
  },
  '2.0.0': {
    summary: [
      'Upgraded to CyberDots 2.0 with LingGo focused as the built-in AI assistant suite and dual-track zero-breakage compatibility.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Brand hierarchy & Orbit C-Dot mark',
            text: 'Introduced CyberDots 2.0 with a 7×7 Orbit C-Dot emblem accented in Polar Blue while keeping LingGo for the AI assistant suite.',
          },
          {
            lead: 'Neutral sample assets & unified tokens',
            text: 'Replaced legacy sample assets with a neutral geometric shield and unified CSS variables, storage keys, and transition events under CyberDots.',
          },
          {
            lead: 'Decoupled transitions & starter presets',
            text: 'Extracted the general screen-wipe transition and added full-stack and lite starter presets while preserving per-module selection.',
          },
          {
            lead: 'Dual-track CLI & migration helper',
            text: 'Added CyberDots CLI and MCP entrypoints with in-place 1.x lockfile compatibility, a migration command, and an upgrade guide.',
          },
        ],
      },
    ],
  },
  '1.8.0': {
    summary: [
      'Universal host decoupling, three core extension slots, full-stack performance upgrades, and zero-clone remote distribution.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Two-layer foundation & headless server',
            text: 'Split a UI-free runtime and standalone server package so backend upgrades never touch host UI.',
          },
          {
            lead: 'Three extension slots & new addons',
            text: 'Added request context pass-through, execution middleware, tool loopback, and a ready-to-use agent runner.',
          },
          {
            lead: 'Full-stack performance boost',
            text: 'Accelerated streaming chat rendering, context pruning, vision matching, and live streams, plus MySQL migrations.',
          },
          {
            lead: 'Remote registry & onboarding',
            text: 'Added project init wizard, architecture diagrams, and remote zero-clone installs with SHA-256 verification.',
          },
        ],
      },
    ],
  },
  '1.6.2': {
    summary: [
      'Prevented partial syncs from overwriting local edits and added core upgrade rollback with unified MCP validation.',
    ],
  },
  '1.6.1': {
    summary: [
      'Launched the official documentation site and a six-tool stdio MCP server.',
    ],
  },
  '1.6.0': {
    summary: [
      'Visual tokens and the Agent kit are now completely framework-agnostic for any React stack.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Standalone visual token layer',
            text: 'Separated framework-free visual tokens from Mantine overrides across Light, Dark, and Blue themes.',
          },
          {
            lead: 'Framework-free Agent drawer',
            text: 'Rewrote chat drawer, settings modal, and confirmation cards in plain React with zero Mantine dependency.',
          },
          {
            lead: 'All 8 addons decoupled',
            text: 'Removed external UI framework bindings from every addon so modules can be added cleanly on demand.',
          },
        ],
      },
    ],
  },
  '1.5.0': {
    summary: [
      'Unified directory layout, single-entry CLI registry engine, and a redesigned interactive showcase.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Three-tier source consolidation',
            text: 'Aligned UI, core drawer, and addon directories into a single canonical source with zero duplication.',
          },
          {
            lead: 'Unified registry & CLI engine',
            text: 'Managed all 16 modules with one manifest supporting list, add, sync, diff, push-back, and verify.',
          },
          {
            lead: 'Smooth legacy compatibility',
            text: 'Kept thin wrappers for older scripts, dual lockfile updates, and lockless legacy project adoption.',
          },
          {
            lead: 'Redesigned showcase gallery',
            text: 'Rebuilt into a sidebar-plus-gallery docs site with one-click CLI copy and mobile responsiveness.',
          },
        ],
      },
    ],
  },
  '1.4.5': {
    summary: [
      'Added framework-free AdminDotButton to unify back and entry button visuals and motion.',
    ],
  },
  '1.4.4': {
    summary: [
      'Unified app-hub entry button backgrounds and dot textures while fixing Mantine style overrides.',
    ],
  },
  '1.4.3': {
    summary: [
      'Eliminated sub-pixel text blur during hover and click transitions on dot-scan buttons.',
    ],
  },
  '1.4.2': {
    summary: [
      'Standardized dot-matrix direction arrows, button micro-interactions, and unified overlay easing curves.',
    ],
  },
  '1.4.1': {
    summary: [
      'Added framework-free admin form controls including date ranges, multi-timezone tips, grouped selects, and multi-lang tabs.',
    ],
  },
  '1.4.0': {
    summary: [
      'Introduced managed UI shell sync, visual motion system, four new addons, and database persistence rules.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Managed UI shell & two-way sync',
            text: 'Added SHA-256 overwrite guards, unified Chinese admin typography scale, and dark switch contrast.',
          },
          {
            lead: 'Full-screen motion & skeletons',
            text: 'Shipped hexagonal dot-wipe transitions and framework-free dynamic skeleton components.',
          },
          {
            lead: 'Four new optional addons',
            text: 'Added live viewport streaming, hybrid vision locator, passive network observer, and mobile QA kit.',
          },
          {
            lead: 'Cross-project governance',
            text: 'Enforced real database persistence for Agent hosts and added read-only cross-project inspection.',
          },
        ],
      },
    ],
  },
  '1.1.0': {
    summary: [
      'First stable standalone release verified across fresh installs, host integration, upgrades, and rollbacks.',
    ],
    sections: [
      {
        bullets: [
          {
            lead: 'Safe upgrades with backups',
            text: 'Supports explicit core/UI upgrades with automatic backups while leaving host auth and routes untouched.',
          },
          {
            lead: 'Canonical standalone repository',
            text: 'Retired legacy host-embedded copies and added automated upgrade and rollback verification.',
          },
        ],
      },
    ],
  },
  '1.1.0-rc.2': {
    summary: [
      'Added explicit scope isolation and server-side permission checks for document, config, and rate operations.',
    ],
  },
  '1.1.0-rc.1': {
    summary: [
      'First local release candidate establishing core chat, confirmation cards, reconnect recovery, and starter templates.',
    ],
  },
};
