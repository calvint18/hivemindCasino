import type { SlotConfig } from "../types";

function computeTotalBet(cfg: SlotConfig) {
  const denom = cfg.betting.denom;
  const bpl = cfg.betting.betPerLine;
  const lines = cfg.betting.enabledPaylines.length;
  return denom * bpl * lines;
}

export default function BetControls({
  cfg,
  onChange
}: {
  cfg: SlotConfig;
  onChange: (next: SlotConfig) => void;
}) {
  const totalLines = cfg.paylines.length;
  const activeCount = cfg.betting.enabledPaylines.length;

  return (
    <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
      <div style={{ fontWeight: 800 }}>Bet Controls</div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          Denom:
          <select
            value={cfg.betting.denom}
            onChange={(e) => {
              const next = structuredClone(cfg);
              next.betting.denom = Number(e.target.value);
              onChange(next);
            }}
          >
            {cfg.betting.denomOptions.map(v => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          Bet / line:
          <select
            value={cfg.betting.betPerLine}
            onChange={(e) => {
              const next = structuredClone(cfg);
              next.betting.betPerLine = Number(e.target.value);
              onChange(next);
            }}
          >
            {cfg.betting.betPerLineOptions.map(v => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          Lines:
          <input
            type="range"
            min={1}
            max={totalLines}
            value={activeCount}
            onChange={(e) => {
              const n = Number(e.target.value);
              const next = structuredClone(cfg);
              next.betting.enabledPaylines = Array.from({ length: n }, (_, i) => i);
              onChange(next);
            }}
          />
          <b>{activeCount}/{totalLines}</b>
        </label>

        <div style={{ marginLeft: "auto", fontWeight: 800 }}>
          Total Bet: ${computeTotalBet(cfg).toFixed(2)}
        </div>
      </div>
    </div>
  );
}
