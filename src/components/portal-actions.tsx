"use client";
import { Printer } from "lucide-react";

export function PortalPrintButton() {
  return (
    <button type="button" className="button primary" onClick={() => window.print()}>
      <Printer size={16} />
      Cetak / simpan PDF
    </button>
  );
}
