import type { MetadataRoute } from "next";

// Private areas are never meant to be indexed. The learning pages, portal,
// admin area and API all sit behind authentication; per-route metadata also
// sets noindex on the learner surfaces.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/learn", "/portal", "/admin", "/api", "/print"],
      },
    ],
  };
}
