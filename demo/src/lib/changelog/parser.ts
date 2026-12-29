import fs from 'node:fs';
import path from 'node:path';
import type { ChangelogBullet, ChangelogRelease, ChangelogReleaseKind, ChangelogSection } from './types';

const RELEASE_HEADING_RE = /^##\s+\[?([^\]\s]+)\]?(?:\s*(?:·|-|—|–)\s*(\d{4}-\d{2}-\d{2}))?\s*$/;
const SECTION_HEADING_RE = /^###\s+(.+)$/;
const NESTED_BULLET_RE = /^\s{2,}-\s+(.*)$/;
const TOP_BULLET_RE = /^-\s+(.*)$/;
const LEAD_FULL_RE = /^\*\*([^*]+)\*\*\s*[:：]\s*(.*)$/;

export function classifyReleaseKind(version: string): ChangelogReleaseKind {
  if (/-(?:rc|alpha|beta|pre)/i.test(version)) {
    return 'prerelease';
  }
  const match = version.match(/^\d+\.\d+\.(\d+)/);
  if (match && match[1] === '0') {
    return 'major-minor';
  }
  return 'patch';
}

export function toReleaseAnchorId(version: string): string {
  return `v${version.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
}

function parseBulletText(raw: string): ChangelogBullet {
  const trimmed = raw.trim();
  const leadMatch = trimmed.match(LEAD_FULL_RE);
  if (leadMatch) {
    return {
      lead: leadMatch[1].trim(),
      text: leadMatch[2].trim(),
    };
  }
  return { text: trimmed };
}

interface MutableSection {
  heading?: string;
  bullets: Array<{
    lead?: string;
    text: string;
    children: ChangelogBullet[];
  }>;
}

interface MutableRelease {
  id: string;
  version: string;
  date: string | null;
  kind: ChangelogReleaseKind;
  isLatest: boolean;
  summary: string[];
  sections: MutableSection[];
}

function finalizeSection(section: MutableSection): ChangelogSection {
  return {
    ...(section.heading ? { heading: section.heading } : {}),
    bullets: section.bullets.map((b) =>
      b.children.length > 0
        ? { ...(b.lead ? { lead: b.lead } : {}), text: b.text, children: b.children }
        : { ...(b.lead ? { lead: b.lead } : {}), text: b.text }
    ),
  };
}

export function parseChangelogMarkdown(raw: string): ChangelogRelease[] {
  const lines = raw.split(/\r?\n/);
  const releases: MutableRelease[] = [];
  let current: MutableRelease | null = null;
  let activeSection: MutableSection | null = null;

  const ensureSection = (): MutableSection => {
    if (!activeSection) {
      activeSection = { bullets: [] };
      current?.sections.push(activeSection);
    }
    return activeSection;
  };

  for (const line of lines) {
    const trimmed = line.trim();

    const releaseMatch = line.match(RELEASE_HEADING_RE);
    if (releaseMatch) {
      const version = releaseMatch[1].trim();
      const date = releaseMatch[2] ?? null;
      current = {
        id: toReleaseAnchorId(version),
        version,
        date,
        kind: classifyReleaseKind(version),
        isLatest: false,
        summary: [],
        sections: [],
      };
      activeSection = null;
      releases.push(current);
      continue;
    }

    if (!current || trimmed.length === 0) {
      continue;
    }

    const sectionMatch = line.match(SECTION_HEADING_RE);
    if (sectionMatch) {
      activeSection = { heading: sectionMatch[1].trim(), bullets: [] };
      current.sections.push(activeSection);
      continue;
    }

    const nestedMatch = line.match(NESTED_BULLET_RE);
    if (nestedMatch) {
      const section = ensureSection();
      const lastBullet = section.bullets[section.bullets.length - 1];
      const parsedChild = parseBulletText(nestedMatch[1]);
      if (lastBullet) {
        lastBullet.children.push(parsedChild);
      } else {
        section.bullets.push({ ...parsedChild, children: [] });
      }
      continue;
    }

    const bulletMatch = line.match(TOP_BULLET_RE);
    if (bulletMatch) {
      const section = ensureSection();
      section.bullets.push({ ...parseBulletText(bulletMatch[1]), children: [] });
      continue;
    }

    if (current.sections.length === 0) {
      current.summary.push(trimmed);
    } else {
      const section = ensureSection();
      const lastBullet = section.bullets[section.bullets.length - 1];
      if (lastBullet && lastBullet.children.length > 0) {
        const tail = lastBullet.children[lastBullet.children.length - 1];
        lastBullet.children[lastBullet.children.length - 1] = {
          ...tail,
          text: `${tail.text} ${trimmed}`,
        };
      } else if (lastBullet) {
        lastBullet.text = lastBullet.text ? `${lastBullet.text} ${trimmed}` : trimmed;
      } else {
        current.summary.push(trimmed);
      }
    }
  }

  const latestIndex = releases.findIndex((r) => r.kind !== 'prerelease');
  if (latestIndex >= 0) {
    releases[latestIndex].isLatest = true;
  } else if (releases.length > 0) {
    releases[0].isLatest = true;
  }

  return releases.map((r) => ({
    id: r.id,
    version: r.version,
    date: r.date,
    kind: r.kind,
    isLatest: r.isLatest,
    summary: r.summary,
    sections: r.sections.map(finalizeSection),
  }));
}

export function loadChangelogReleases(changelogPath?: string): ChangelogRelease[] {
  const candidates = changelogPath
    ? [changelogPath]
    : [
        path.resolve(process.cwd(), '../CHANGELOG.md'),
        path.resolve(process.cwd(), 'CHANGELOG.md'),
      ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      return parseChangelogMarkdown(raw);
    }
  }

  throw new Error(`CHANGELOG.md not found in: ${candidates.join(', ')}`);
}
