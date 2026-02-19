import LeftPanel from '@/components/layout/LeftPanel';
import CenterPanel from '@/components/layout/CenterPanel';
import RightPanel from '@/components/layout/RightPanel';

export default function Home() {
  return (
    <main className="flex h-screen w-screen overflow-hidden bg-white">
      {/* Left Panel: 25% */}
      <aside className="w-1/4 h-full border-r border-gray-200">
        <LeftPanel />
      </aside>

      {/* Center Panel: 50% */}
      <section className="w-1/2 h-full bg-gray-50">
        <CenterPanel />
      </section>

      {/* Right Panel: 25% */}
      <aside className="w-1/4 h-full border-l border-gray-200">
        <RightPanel />
      </aside>
    </main>
  );
}
