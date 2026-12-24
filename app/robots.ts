import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/supplier/", "/api/"],
    },
    sitemap: "https://project-business-iota.vercel.app/sitemap.xml",
  };
}
