"use client";
import { RefreshCw } from "lucide-react";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="guide-page"><h1>Ruang kerja belum dapat dimuat</h1><p>Terjadi kendala saat membaca data. Coba muat ulang halaman. Jika berulang, periksa log server dan ketersediaan database.</p><button className="button primary" onClick={reset}><RefreshCw size={17} />Coba kembali</button></main>;
}
