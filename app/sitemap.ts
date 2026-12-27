
import type { MetadataRoute } from "next";

const baseUrl = "https://intentharbour.vercel.app";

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
    {
      url: `${baseUrl}/industrial-racking-uk/guide`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/industrial-racking-uk/mezzanine-guide`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}
