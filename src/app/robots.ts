import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/challenge", "/gameMode", "/online", "/privacy", "/register"],
      disallow: [
        "/api/",
        "/chessboard",
        "/chooseTime",
        "/friends",
        "/games",
        "/leaderboard",
        "/player/",
        "/profile",
        "/settingsProfile",
        "/statistics",
      ],
    },
  };
}
