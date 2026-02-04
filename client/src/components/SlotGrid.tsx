import type { Grid, SlotConfig } from "../types";

function labelFor(cfg: SlotConfig, id: string) {
  const s = cfg.symbols.find(x => x.id === id);
  return s?.label ?? id;
}

export default function SlotGrid({
  cfg,
  grid,
  title,
  highlights
}: {
  cfg: SlotConfig;
  grid: Grid;
  title?: string;
  highlights?: Set<string>; // key: `${reel},${row}`
}) {
  const reels = cfg.reels;
  const rows = cfg.rows;

  return (
    <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
      {title && <div style={{ fontWeight: 700, marginBottom: 8 }}>{title}</div>}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${reels}, 140px)`, gap: 8 }}>
        {Array.from({ length: reels }).map((_, r) => (
          <div key={r} style={{ display: "grid", gridTemplateRows: `repeat(${rows}, 60px)`, gap: 8 }}>
            {Array.from({ length: rows }).map((__, row) => {
              const cell = grid?.[r]?.[row];
              const id = cell?.symbolId ?? "—";
              const showValue = typeof cell?.ballValue === "number";
              const isHL = highlights?.has(`${r},${row}`) ?? false;

              return (
                <div
                  key={row}
                  style={{
                    border: isHL ? "2px solid #f5c542" : "1px solid #555",
                    boxShadow: isHL ? "0 0 0 2px rgba(245,197,66,0.25)" : "none",
                    borderRadius: 10,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    padding: 8,
                    background: "#111",
                    color: "white"
                  }}
                >
                  <div style={{ fontSize: 12, opacity: 0.85 }}>{labelFor(cfg, id)}</div>
                  {showValue && <div style={{ fontSize: 18, fontWeight: 800 }}>${cell!.ballValue}</div>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
