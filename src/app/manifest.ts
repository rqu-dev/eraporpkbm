import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "eRaporPK — Pendidikan Kesetaraan",
    short_name: "eRaporPK",
    description: "Sistem pengelolaan hasil belajar pendidikan kesetaraan Paket A, B, dan C.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8fc",
    theme_color: "#153B68",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml"
      }
    ]
  };
}
