import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Barcode,
  QrCode,
  Wifi,
  Calculator,
  FileText,
  Receipt,
  Tag,
  IdCard,
  ClipboardList,
  UtensilsCrossed,
  ChefHat,
  QrCode as QrMenuIcon,
  CalendarClock,
  MessageSquareText,
  BrainCircuit,
} from "lucide-react";
import { Card, CardContent, Badge } from "@zaroda/ui";

export const metadata: Metadata = {
  title: "Free Business Tools — Zaroda Shop",
  description: "Free, browser-based tools for Kenyan shops — barcode, QR & WiFi QR codes, invoices, receipts, price tags, business cards, purchase orders, and a profit margin calculator. No sign-up required.",
  alternates: { canonical: "https://zarodashop.com/tools" },
};

type Tool = {
  icon: LucideIcon;
  color: string;
  title: string;
  description: string;
  href: string;
  comingSoon?: boolean;
  inAccount?: boolean;
};

const LIVE_TOOLS: Tool[] = [
  {
    icon: Barcode,
    color: "bg-primary-600",
    title: "Barcode Generator",
    description: "Generate CODE128 or EAN-13 barcodes and download them as PNG.",
    href: "/tools/barcode",
  },
  {
    icon: QrCode,
    color: "bg-accent-500",
    title: "QR Code Generator",
    description: "Turn a link or piece of text into a scannable QR code.",
    href: "/tools/qr",
  },
  {
    icon: Wifi,
    color: "bg-accent-500",
    title: "WiFi QR Generator",
    description: "Generate a QR code that connects to your shop WiFi automatically.",
    href: "/tools/wifi",
  },
  {
    icon: Calculator,
    color: "bg-primary-600",
    title: "Profit Margin Calculator",
    description: "Work out profit, margin %, and markup % in KES — or reverse it to find a selling price.",
    href: "/tools/margin",
  },
  {
    icon: FileText,
    color: "bg-secondary-700",
    title: "Invoice Generator",
    description: "Build a line-item invoice with tax and totals, then export it as a PDF.",
    href: "/tools/invoice",
  },
  {
    icon: Receipt,
    color: "bg-secondary-700",
    title: "Receipt Generator",
    description: "Create a thermal-style receipt in KES — print it or export as a PDF.",
    href: "/tools/receipt",
  },
  {
    icon: Tag,
    color: "bg-warning-600",
    title: "Price Tag Generator",
    description: "Print a sheet of price tags with an optional barcode.",
    href: "/tools/pricetag",
  },
  {
    icon: IdCard,
    color: "bg-success-600",
    title: "Business Card Generator",
    description: "Design a simple business card and download it as PNG or PDF.",
    href: "/tools/businesscard",
  },
  {
    icon: ClipboardList,
    color: "bg-secondary-700",
    title: "Purchase Order Generator",
    description: "Build a supplier purchase order in KES and export it as a PDF.",
    href: "/tools/purchaseorder",
  },
];

const ACCOUNT_TOOLS: Tool[] = [
  {
    icon: UtensilsCrossed,
    color: "bg-primary-600",
    title: "Menu Maker",
    description: "Your menu online, built from your products. A dish hides by itself when an ingredient runs out.",
    href: "/signup",
    inAccount: true,
  },
  {
    icon: QrMenuIcon,
    color: "bg-accent-500",
    title: "QR Menu Generator",
    description: "A QR code for every table: guests scan, see the menu and order from their seat.",
    href: "/signup",
    inAccount: true,
  },
  {
    icon: ChefHat,
    color: "bg-accent-500",
    title: "Menu Engineering",
    description: "See which dishes actually make money: stars, plowhorses, puzzles and dogs, with what to do about each.",
    href: "/signup",
    inAccount: true,
  },
  {
    icon: CalendarClock,
    color: "bg-primary-600",
    title: "Schedule Manager",
    description: "Plan staff shifts across your branches with the staff roster.",
    href: "/signup",
    inAccount: true,
  },
  {
    icon: BrainCircuit,
    color: "bg-accent-500",
    title: "AI Business Analyser",
    description: "A weekly written summary of your sales, stock and spending, and answers to your questions. On paid plans.",
    href: "/signup",
    inAccount: true,
  },
];

const COMING_SOON_TOOLS: Tool[] = [
  {
    icon: MessageSquareText,
    color: "bg-secondary-400",
    title: "Bulk Messaging",
    description: "Send SMS/WhatsApp promotions to your customer list.",
    href: "#",
    comingSoon: true,
  },
];

function ToolCard({ tool }: { tool: Tool }) {
  const Icon = tool.icon;
  const content = (
    <Card
      className={`flex h-full flex-col transition-shadow ${
        tool.comingSoon ? "opacity-60" : "group-hover:shadow-md group-hover:border-primary-600/40"
      }`}
    >
      <CardContent className="flex h-full flex-col">
        <div className="flex items-center justify-between">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tool.color} text-white`}>
            <Icon size={20} strokeWidth={2} />
          </div>
          {tool.comingSoon && <Badge variant="neutral">Coming soon</Badge>}
          {tool.inAccount && <Badge variant="primary">In your account</Badge>}
        </div>
        <h2 className="mt-4 font-semibold text-foreground">{tool.title}</h2>
        <p className="mt-1.5 flex-1 text-sm text-secondary-500">{tool.description}</p>
        {(tool.comingSoon || tool.inAccount) && <p className="mt-2 text-xs text-secondary-400">{tool.inAccount ? "Start a free trial to use it" : "Available with your Zaroda account"}</p>}
      </CardContent>
    </Card>
  );

  if (tool.comingSoon) {
    return (
      <div className="cursor-not-allowed" aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <Link href={tool.href} className="group block h-full">
      {content}
    </Link>
  );
}

export default function ToolsPage() {
  return (
    <main>
      <section className="mx-auto max-w-3xl px-6 py-16 text-center">
        <Badge variant="primary">Free tools</Badge>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-foreground">Free business tools</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-secondary-500">
          Practical tools for running a Kenyan shop — no sign-up, nothing sent to a server. They run right
          here in your browser.
        </p>
      </section>

      <section className="pb-8">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {LIVE_TOOLS.map((tool) => (
              <ToolCard key={tool.title} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="pt-8">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-lg font-semibold text-foreground">In your Zaroda account</h2>
          <p className="mt-1 text-sm text-secondary-500">Already built into Zaroda Shop, the POS & ERP for restaurants and shops.</p>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {ACCOUNT_TOOLS.map((tool) => (
              <ToolCard key={tool.title} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="pb-16 pt-8">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-lg font-semibold text-foreground">Coming soon</h2>
          <p className="mt-1 text-sm text-secondary-500">Built into your Zaroda account as they ship.</p>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {COMING_SOON_TOOLS.map((tool) => (
              <ToolCard key={tool.title} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface py-16 text-center">
        <div className="mx-auto max-w-3xl px-6">
          <h2 className="text-2xl font-bold text-foreground">Want these built into your till?</h2>
          <p className="mt-2 text-secondary-500">
            Zaroda Shop handles barcodes, receipts, stock and the books automatically, from the point of sale to the accounts.
          </p>
          <Link href="/signup" className="mt-6 inline-block rounded-md bg-primary-600 px-6 py-3 font-semibold text-white hover:bg-primary-700">
            Start free trial
          </Link>
        </div>
      </section>
    </main>
  );
}
