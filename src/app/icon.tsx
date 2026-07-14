import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#f6f3ee",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 3, height: 46, transform: "rotate(-5deg)", width: 46 }}>
          <div style={{ background: "#1d1b19", borderRadius: "10px 4px 4px 4px", height: 21.5, width: 21.5 }} />
          <div style={{ background: "#ff5b3d", borderRadius: "4px 10px 4px 4px", height: 21.5, width: 21.5 }} />
          <div style={{ background: "#9d7cf4", borderRadius: "4px 4px 4px 10px", height: 21.5, width: 21.5 }} />
          <div style={{ background: "#b7de68", borderRadius: "4px 4px 10px 4px", height: 21.5, width: 21.5 }} />
        </div>
      </div>
    ),
    size,
  );
}
