import type { Metadata } from "next";

/** Own title, description and canonical URL for a section page (the root layout's canonical is Home). */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return { title, description, alternates: { canonical: path }, openGraph: { title: `${title} · GeoNerds`, description, url: path } };
}
