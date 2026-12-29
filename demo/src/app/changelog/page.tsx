import type { Metadata } from 'next';
import registry from '../../../../registry.json';
import ChangelogView from '@/components/changelog/ChangelogView';
import { loadChangelogReleases } from '@/lib/changelog/parser';

export const metadata: Metadata = {
  title: '更新日志 · 灵构 LingGO',
  description: '灵构 LingGO 版本演进记录，同步自仓库 CHANGELOG.md，涵盖架构解耦、性能优化与插件更新。',
};

export default function ChangelogPage() {
  const releases = loadChangelogReleases();
  return <ChangelogView version={registry.version} releases={releases} />;
}
