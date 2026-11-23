/** One picture per distinct material on the document, captioned with the line numbers it appears on. */
export type MaterialImageLine = {
  itemNo: number;
  materialId: string | null | undefined;
  label: string;
  imageUrl: string | null | undefined;
};

/** Older uploads were stored as "/uploads/x"; they are served from /api/uploads. */
export function materialImageSrc(url: string) {
  return url.startsWith("/uploads") ? `/api${url}` : url;
}
const imgSrc = materialImageSrc;

export function collectMaterialImages(lines: MaterialImageLine[]) {
  const byMaterial = new Map<string, { items: number[]; label: string; src: string }>();
  for (const l of lines) {
    if (!l.materialId || !l.imageUrl) continue;
    const entry = byMaterial.get(l.materialId);
    if (entry) entry.items.push(l.itemNo);
    else byMaterial.set(l.materialId, { items: [l.itemNo], label: l.label, src: imgSrc(l.imageUrl) });
  }
  return [...byMaterial.values()];
}

export default function MaterialImagesPrint({ lines, style }: { lines: MaterialImageLine[]; style?: React.CSSProperties }) {
  const images = collectMaterialImages(lines);
  if (images.length === 0) return null;
  return (
    <div style={{ fontSize: "10px", ...style }}>
      <div style={{ fontWeight: "bold", marginBottom: "6px" }}>Material Images :</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
        {images.map((m) => (
          <div key={m.src + m.items.join(",")} style={{ width: "110px", textAlign: "center", breakInside: "avoid" }}>
            <div style={{ height: "80px", border: "1px solid #ccc", display: "flex", alignItems: "center", justifyContent: "center", padding: "2px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.src} alt={m.label} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
            </div>
            <div style={{ marginTop: "2px", lineHeight: 1.25 }}>
              <span>Item {m.items.join(", ")}</span>
              <div className="dyn" style={{ wordBreak: "break-word" }}>{m.label}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
