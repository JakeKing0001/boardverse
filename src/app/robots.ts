import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/challenge", "/gameMode", "/learn", "/online", "/privacy", "/register"],
      disallow: [
        "/admin",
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
