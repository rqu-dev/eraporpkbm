import type { Metadata, Viewport } from "next";
import "./erapor-ui.css";

export const metadata: Metadata = {
  title: "e-Rapor Pendidikan Kesetaraan — Terintegrasi Dapodik",
  description: "Aplikasi e-Rapor Pendidikan Kesetaraan berbasis Next.js 16 yang terintegrasi Web Service Dapodik lokal untuk Paket A, B, dan C."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fc" },
    { media: "(prefers-color-scheme: dark)", color: "#101722" }
  ]
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
