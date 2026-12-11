"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** A QR code drawn in the browser, so it can carry this visitor's own address and a token the build never saw. */
export default function Qr({ value, label, className }: { value: string; label: string; className: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: "svg", margin: 0 }).then((s) => { if (live) setSvg(s); }, () => { if (live) setSvg(""); });
    return () => { live = false; };
  }, [value]);
  return <span className={className} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}
