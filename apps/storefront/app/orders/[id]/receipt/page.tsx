import type { Metadata } from "next";
import ShopperReceiptView from "../../../../components/shopper-receipt";

// Same as the order page: a guest's private link key is in the address.
export const metadata: Metadata = { title: "Receipt", robots: { index: false }, referrer: "no-referrer" };

export default async function ReceiptPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  return <ShopperReceiptView orderId={params.id} guestKey={typeof searchParams.k === "string" ? searchParams.k : undefined} />;
}
