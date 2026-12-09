import type { Metadata } from "next";
import WholesaleClaim from "../../../../components/wholesale-claim";

export const metadata: Metadata = { title: "Wholesale prices", robots: { index: false } };

export default async function WholesalePage(props: { params: Promise<{ slug: string }>; searchParams: Promise<{ k?: string }> }) {
  const [{ slug }, { k }] = await Promise.all([props.params, props.searchParams]);
  return <WholesaleClaim slug={slug} linkKey={k ?? ""} />;
}
