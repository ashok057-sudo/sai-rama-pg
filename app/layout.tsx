import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sai Rama Men's PG Management",
  description: "Hostel management system for Sai Rama Men's PG, KPHB Colony, Hyderabad.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Sai Rama PG", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#1e40af",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
