import type { MetadataRoute } from "next";

const baseUrl = "https://project-business-iota.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: baseUrl,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/industrial-racking-uk`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
  ];
}
