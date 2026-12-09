import { ImageResponse } from "next/og";

// Static branded OG card (1200×630): the wall, the seal, the dare.
// No run data — per-verdict cards are generated in the browser.
export const alt = "SWARM VERDICT — put a contract, the swarm votes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "64px 72px",
          background:
            "radial-gradient(600px 400px at 8% 0%, rgba(255,46,154,0.16), transparent 70%), radial-gradient(700px 500px at 95% 15%, rgba(200,255,31,0.12), transparent 70%), #070B14",
          color: "#E8EEF9",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "#8FA3C4" }}>
          PFP SWARM · ONCHAIN COUNCIL
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 92,
            fontWeight: 800,
            lineHeight: 1.05,
            marginTop: 26,
            color: "#F2F6FF",
            textShadow: "5px 5px 0 #FF2E9A",
          }}
        >
          SWARM VERDICT
        </div>
        <div style={{ display: "flex", fontSize: 40, marginTop: 30, color: "#E8EEF9" }}>
          Put a contract. The swarm votes.
        </div>
        <div style={{ display: "flex", fontSize: 28, marginTop: 14, color: "#8FA3C4" }}>
          Ten pests. Ten declared rules. Every figure on the table — live CoinGecko data.
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 44,
            fontSize: 24,
            color: "#8FA3C4",
          }}
        >
          PFP SWARM · pfpests.xyz · built by TIDElabs · Data: CoinGecko
        </div>
      </div>
    ),
    { ...size },
  );
}
