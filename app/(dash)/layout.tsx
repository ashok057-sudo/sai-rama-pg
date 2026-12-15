import { AuthProvider } from "@/components/auth";
import { Nav } from "@/components/nav";
import { PWA } from "@/components/pwa";
import { BranchProvider } from "@/components/branch";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <BranchProvider>
        <div className="flex min-h-screen flex-col md:flex-row">
          <PWA />
          <Nav />
          <main className="min-w-0 flex-1 pb-24 md:pb-0">
            <div className="mx-auto max-w-7xl p-3 sm:p-4 md:p-6">{children}</div>
          </main>
        </div>
      </BranchProvider>
    </AuthProvider>
  );
}
