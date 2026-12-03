import type { Metadata } from "next";
import "./globals.css";
import { WebAnalytics } from "@zaroda/ui";
import { AppFooter } from "../components/app-footer";
import StaffAlerts from "../components/staff-alerts";
import RouteGuard from "../components/route-guard";
import InstallPrompt from "../components/install-prompt";

export const metadata: Metadata = {
  title: "ZARODA BIZZ — POS & ERP",
  description: "ZARODA BIZZ: POS and ERP for Kenyan businesses — Shop, Build, Shamba and Rentals in one sign-in.",
  // Installable on phones and computers (components/install-prompt.tsx); the team pages set their own.
  manifest: "/app.webmanifest",
  appleWebApp: { capable: true, title: "ZARODA BIZZ", statusBarStyle: "black-translucent" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <RouteGuard>{children}</RouteGuard>
        <StaffAlerts />
        <InstallPrompt />
        <AppFooter />
        <WebAnalytics tokens={process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN} />
      </body>
    </html>
  );
}
