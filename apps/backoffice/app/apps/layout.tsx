import type { Metadata } from "next";

const site = (process.env.NEXT_PUBLIC_POS_DOMAIN ?? process.env.POS_DOMAIN ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
const title = "ZARODA apps";
const description = "One sign-in for every ZARODA business: Shop (point of sale), Build (construction), Shamba (farms) and Rentals (landlords).";

/** What a shared link to /apps shows on WhatsApp, Facebook, X and in texts: the title, a line and the ZARODA apps picture. */
export const metadata: Metadata = {
  ...(site ? { metadataBase: new URL(`https://${site}`) } : {}),
  title,
  description,
  alternates: { canonical: "/apps" },
  openGraph: { type: "website", siteName: "ZARODA", title, description, url: "/apps", images: [{ url: "/apps-share.jpg", width: 1200, height: 630, alt: "ZARODA apps: Shop, Build, Shamba and Rentals" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/apps-share.jpg"] },
};

export default function AppsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
