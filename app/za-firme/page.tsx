"use client";

import { useEffect } from "react";
import { PromoZaFirme } from "../../components/promo/Promo";

// Za firme: jedno dugme za prijavu biznisa, bez videa, demoa i cjenovnika.
export default function ZaFirmePage() {
  useEffect(() => {
    document.title = "Za firme – POSLO ONE";
  }, []);
  return <PromoZaFirme />;
}
