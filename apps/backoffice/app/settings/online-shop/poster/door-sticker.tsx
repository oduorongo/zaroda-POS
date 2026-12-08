const NAVY = "#0f1f45";
const NAVY_GLOSS = "radial-gradient(120% 140% at 15% 0%, #23407e 0%, #142a5c 38%, #0f1f45 70%, #0a1633 100%)";
const SHEEN = "linear-gradient(115deg, transparent 0 46%, rgba(255,255,255,.07) 46% 58%, transparent 58%)";
const GOLD_METAL = "linear-gradient(180deg, #f6e08a 0%, #e2c158 38%, #d4af37 55%, #b38b22 100%)";
const ORANGE_GLOSS = "linear-gradient(180deg, #ffb057 0%, #f5820a 55%, #dc6a00 100%)";
const metal = { background: GOLD_METAL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } as const;

/**
 * A 200 mm square sticker for the shop door or window. It answers the customer's question "why must I come in?": scan,
 * see the stock, pay with M-Pesa, a rider brings it. The QR opens the shop's own online page.
 */
export function DoorSticker({ qr, shopName, shopUrl, phone, ways }: { qr: string; shopName: string; shopUrl: string; phone: string | null; ways: string }) {
  return (
    <div
      style={{
        width: "200mm",
        height: "200mm",
        background: NAVY_GLOSS,
        color: "#fff",
        fontFamily: "Arial, Helvetica, sans-serif",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        boxShadow: "0 4px 24px rgba(0,0,0,0.25)",
      }}
    >
      <div style={{ position: "absolute", inset: 0, background: SHEEN }} />
      <div style={{ position: "relative", textAlign: "center", padding: "10mm 12mm 0" }}>
        <div style={{ fontSize: "5mm", fontWeight: 800, letterSpacing: "1.2mm", ...metal }}>{shopName.toUpperCase()}</div>
        <div style={{ fontSize: "14mm", fontWeight: 900, lineHeight: 1.02, marginTop: "3mm", fontStyle: "italic" }}>
          No need to <span style={metal}>come in.</span>
        </div>
        <div style={{ fontSize: "5.2mm", color: "#d6dbea", marginTop: "3mm", lineHeight: 1.3 }}>
          See our stock on your phone, pay with M-Pesa,
          <br />
          and a rider brings it to you.
        </div>
      </div>

      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: "9mm", marginTop: "9mm" }}>
        <div style={{ background: GOLD_METAL, padding: "2.2mm", borderRadius: "7mm", boxShadow: "0 3mm 8mm rgba(0,0,0,.45)" }}>
          <div style={{ background: "#fff", padding: "4mm", borderRadius: "5mm" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
            <img src={qr} alt={`QR code for ${shopName}`} style={{ width: "82mm", height: "82mm", display: "block" }} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4mm" }}>
          {[
            ["1", "Scan", "with your phone camera"],
            ["2", "Choose", "what you want"],
            ["3", "Pay", "with M-Pesa"],
            ["4", "Receive", "pickup or a rider"],
          ].map(([n, title, text]) => (
            <div key={n} style={{ display: "flex", alignItems: "center", gap: "3mm" }}>
              <div
                style={{
                  width: "9mm",
                  height: "9mm",
                  borderRadius: "50%",
                  background: ORANGE_GLOSS,
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,.5)",
                  fontSize: "5mm",
                  fontWeight: 800,
                  lineHeight: "9mm",
                  textAlign: "center",
                  flexShrink: 0,
                }}
              >
                {n}
              </div>
              <div style={{ lineHeight: 1.1 }}>
                <div style={{ fontSize: "5mm", fontWeight: 800 }}>{title}</div>
                <div style={{ fontSize: "3.6mm", color: "#c9d1e6" }}>{text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ position: "relative", fontSize: "4.6mm", color: "#d6dbea", marginTop: "7mm" }}>Changanua, chagua, lipa kwa M-Pesa. Tunakuletea.</div>
      <div style={{ position: "relative", marginTop: "auto", width: "100%", textAlign: "center", padding: "0 10mm 6mm" }}>
        <div style={{ fontSize: "4.8mm", fontWeight: 800 }}>{shopUrl.replace(/^https?:\/\//, "")}</div>
        {(ways || phone) && <div style={{ fontSize: "3.8mm", color: "#c9d1e6", marginTop: "1mm" }}>{[ways, phone ? `Call ${phone}` : null].filter(Boolean).join("   ·   ")}</div>}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.2mm", background: "linear-gradient(90deg, #b38b22, #f6e08a 35%, #d4af37 60%, #f5820a 72%, #ffb057 100%)" }} />
    </div>
  );
}
