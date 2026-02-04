import type { SlotConfig } from "../types";

function pct(n: number) {
  return (n * 100).toFixed(1) + "%";
}

export default function WeightsEditor({
  cfg,
  onChange
}: {
  cfg: SlotConfig;
  onChange: (next: SlotConfig) => void;
}) {
  const symbols = cfg.symbols.map(s => s.id);

  const updateWeight = (reel: number, sym: string, val: number) => {
    const next = structuredClone(cfg);
    next.reelWeights[reel][sym] = Number.isFinite(val) ? Math.max(0, val) : 0;
    onChange(next);
  };

  const totals = cfg.reelWeights.map(w => Object.values(w).reduce((a, b) => a + (b || 0), 0));

  return (
    <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
      <div style={{ fontWeight: 800, marginBottom: 8 }}>Odds / Weights (per reel)</div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", minWidth: 900 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Symbol</th>
              {cfg.reelWeights.map((_, r) => (
                <th key={r} style={{ padding: 8, borderBottom: "1px solid #333" }}>
                  Reel {r + 1} <div style={{ fontSize: 12, opacity: 0.7 }}>Total {totals[r]}</div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {symbols.map(sym => (
              <tr key={sym}>
                <td style={{ padding: 8, borderBottom: "1px solid #222", fontWeight: 700 }}>{sym}</td>
                {cfg.reelWeights.map((w, r) => {
                  const val = w[sym] ?? 0;
                  const p = totals[r] > 0 ? val / totals[r] : 0;
                  return (
                    <td key={r} style={{ padding: 8, borderBottom: "1px solid #222" }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input
                          type="number"
                          value={val}
                          min={0}
                          step={1}
                          onChange={(e) => updateWeight(r, sym, Number(e.target.value))}
                          style={{ width: 80 }}
                        />
                        <span style={{ fontSize: 12, opacity: 0.8 }}>{pct(p)}</span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
        <div style={{ fontWeight: 700 }}>Bonus knobs</div>
        <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
          Free Spins wild boost:
          <input
            type="number"
            step={0.1}
            value={cfg.bonuses.freeSpins.wildBoostFactor}
            onChange={(e) => {
              const next = structuredClone(cfg);
              next.bonuses.freeSpins.wildBoostFactor = Number(e.target.value);
              onChange(next);
            }}
          />
        </label>

        <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
          Ball drop chance:
          <input
            type="number"
            step={0.01}
            value={cfg.bonuses.ballBonus.ballDropChance}
            onChange={(e) => {
              const next = structuredClone(cfg);
              next.bonuses.ballBonus.ballDropChance = Number(e.target.value);
              onChange(next);
            }}
          />
        </label>
      </div>
    </div>
  );
}
