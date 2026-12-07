import { ShipmentTracking } from "@/components/portal/shipment-tracking"

export const dynamic = "force-dynamic"
export const metadata = { title: "Load tracking | Five Nines Logistics", robots: { index: false, follow: false } }

export default async function TrackingPage({ params }: { params: Promise<{ id: string }> }) {
  return <ShipmentTracking role="customer" id={(await params).id} />
}
