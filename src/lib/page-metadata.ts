import type { Metadata } from "next";

/**
 * Own title, description and canonical URL for a section page (the root layout's canonical is Home).
 * A page that describes itself loses the share picture of the root, so it is named here again. A
 * picture of its own next to the page still comes first.
 */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const shared = { title: `${title} · GeoNerds`, description };
  return {
    title, description, alternates: { canonical: path },
    openGraph: { ...shared, type: "website", siteName: "GeoNerds", url: path, images: [{ url: "/opengraph-image", type: "image/jpeg", width: 1200, height: 630, alt: "GeoNerds" }] },
    twitter: { ...shared, card: "summary_large_image", images: [{ url: "/opengraph-image", alt: "GeoNerds" }] },
  };
}
