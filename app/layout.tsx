import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth";

export const metadata: Metadata = {
  title: "Sai Rama Men's PG Management",
  description: "Hostel management system for Sai Rama Men's PG, KPHB Colony, Hyderabad.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Sai Rama PG", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#027a48",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
