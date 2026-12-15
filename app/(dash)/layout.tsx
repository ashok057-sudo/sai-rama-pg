import { Nav } from "@/components/nav";
import { PWA } from "@/components/pwa";
import { BranchProvider } from "@/components/branch";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <BranchProvider>
      <div className="flex min-h-screen">
        <PWA />
        <Nav />
        <main className="flex-1 pb-20 md:pb-0">
          <div className="mx-auto max-w-7xl p-4 md:p-6">{children}</div>
        </main>
      </div>
    </BranchProvider>
  );
}
