import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BoardVerse",
    short_name: "BoardVerse",
    description: "Scacchi in due, online o contro Stockfish.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef1ec",
    theme_color: "#0b5d44",
    icons: [
      {
        src: "/logo_scacchi.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
