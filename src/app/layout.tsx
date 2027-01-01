import type { Metadata, Viewport } from "next";
import "./erapor-ui.css";

export const metadata: Metadata = {
  title: "eRapor PK — Pendidikan Kesetaraan",
  description: "Sistem eRapor PK pengelolaan hasil belajar dan mutu pendidikan kesetaraan Paket A, B, dan C."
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
