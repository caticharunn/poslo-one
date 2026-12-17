"use client";

import { useParams } from "next/navigation";
import FirmPromo from "../../../components/promo/FirmPromo";

// Stranica firme: QR kodovi i dalje rade, ali zakazivanje je samo u aplikaciji.
export default function KatalogSlugPage() {
  const params = useParams();
  return <FirmPromo slug={(params?.slug as string) || ""} />;
}
