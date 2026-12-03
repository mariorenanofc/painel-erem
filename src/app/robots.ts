import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: ["/portal", "/trilhatech", "/hall-da-fama", "/api", "/privacidade"],
      },
    ],
  };
}
