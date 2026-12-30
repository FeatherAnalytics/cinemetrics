import type { Metadata } from "next";

export function pageMetadata(title: string, description: string, path: string): Metadata {
  const image = { url: path + "og.png", width: 1200, height: 630, alt: title };
  return {
    title, description, alternates: { canonical: "./" },
    openGraph: { type: "website", title, description, url: "./", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
