"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSession, clearSession, isBackofficeRole, type Session } from "../../../lib/auth";
import { Nav } from "../../../components/nav";
import { PageHeader } from "../../../components/page-header";
import { MpesaSettingsPanel, type MpesaSettings } from "../../rentals/mpesa-settings";

/** The business's own M-Pesa for till sales: STK push into its Equity account (Tuma) or its own Paybill/Till (Daraja). */
export default function MpesaSettingsPage() {
  const router = useRouter();
  const [session, setSessionState] = useState<Session | null>(null);
  const [settings, setSettings] = useState<(MpesaSettings & { onlineShopReady?: boolean }) | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s || !isBackofficeRole(s.role)) {
      clearSession();
      router.replace("/login");
      return;
    }
    setSessionState(s);
  }, [router]);

  if (!session) return null;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Nav session={session} />
      <PageHeader />
      <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <h1 className="text-xl font-bold">M-Pesa payments</h1>
        <p className="text-sm text-secondary-600">
          When a customer pays by M-Pesa at the till, the cashier taps <strong>Send STK push</strong> and the customer gets a prompt on their phone. Connect
          your own account here so the money goes straight to you:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-secondary-600">
          <li>
            <strong>Tuma</strong>: no Paybill? Sign up at tuma.co.ke with your <strong>Equity Bank</strong> account, then copy the API key from Developer API in
            the Tuma merchant portal. Payments go straight to your Equity account.
          </li>
          <li>
            <strong>My own Paybill / Till</strong>: create an app on Safaricom Daraja, take M-Pesa Express live for your Paybill or Till, and copy the
            consumer key, consumer secret and passkey.
          </li>
        </ul>
        <p className="text-xs text-secondary-500">Type the keys yourself on this device. Never send them to anyone, including Zaroda staff.</p>
        {settings && !settings.ready && settings.onlineShopReady && (
          <p className="rounded-md border border-border p-3 text-sm">Until you connect here, the till uses the M-Pesa you connected for your online shop.</p>
        )}
        <MpesaSettingsPanel
          base="/payments/mpesa"
          what="till sales"
          intro="Customers get an M-Pesa prompt on their phone and the sale is marked paid the moment they enter their PIN. The money goes to YOUR account, never to Zaroda."
          notReady="Not connected yet"
          startOpen
          onChange={setSettings}
        />
      </main>
    </div>
  );
}
