import { WebAnalytics } from "@zaroda/ui";
import type { Metadata } from "next";
import "./globals.css";
import Nav from "../components/nav";
import Footer from "../components/footer";

const TITLE = "Zaroda Shop — POS & ERP for Kenyan Businesses";
const DESCRIPTION =
  "Zaroda Shop is a POS and ERP for Kenyan businesses: the till, stock, buying, staff and payroll, the books, M-Pesa and KRA eTIMS in one system that works offline.";

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Zaroda Shop",
  url: "https://zarodashop.com",
  description: DESCRIPTION,
  logo: "https://zarodashop.com/logo.png",
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  metadataBase: new URL("https://zarodashop.com"),
  keywords: ["ERP Kenya", "POS and ERP Kenya", "business management system Kenya", "SME ERP", "M-Pesa POS", "Kenya point of sale", "retail software Kenya", "eTIMS POS", "offline POS", "supermarket POS Kenya"],
  robots: { index: true, follow: true },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "https://zarodashop.com",
    siteName: "Zaroda Shop",
    type: "website",
    locale: "en_KE",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
        />
        <Nav />
        {children}
        <Footer />
        <WebAnalytics tokens={process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN} />
      </body>
    </html>
  );
}
