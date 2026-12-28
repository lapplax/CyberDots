import registry from '../../../registry.json';
import DemoShowcase from '@/components/DemoShowcase';

export default function HomePage() {
  return (
    <DemoShowcase
      version={registry.version}
      itemCount={Object.keys(registry.items).length}
    />
  );
}
