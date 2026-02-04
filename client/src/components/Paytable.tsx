import type { SlotConfig } from "../types";

function cell(v?: number) {
  return v == null ? "—" : `${v}x`;
}

export default function Paytable({ cfg }: { cfg: SlotConfig }) {
  const wild = cfg.symbols.find(s => s.isWild);
  const scatterId = cfg.bonuses.freeSpins.triggerSymbol;
  const scatter = cfg.symbols.find(s => s.id === scatterId);

  return (
    <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
      <div style={{ fontWeight: 800 }}>Paytable</div>

      <div style={{ opacity: 0.85 }}>
        Payouts are shown as multipliers of <b>Bet/Line</b> (for line wins). Scatter pays (BONUS) are multipliers of{" "}
        <b>{(cfg.scatterPaysOn ?? "totalBet") === "totalBet" ? "Total Bet" : "Bet/Line"}</b>.
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #222" }}>Symbol</th>
            <th style={{ padding: 8, borderBottom: "1px solid #222" }}>3</th>
            <th style={{ padding: 8, borderBottom: "1px solid #222" }}>4</th>
            <th style={{ padding: 8, borderBottom: "1px solid #222" }}>5</th>
          </tr>
        </thead>
        <tbody>
          {cfg.symbols
            .filter(s => s.payouts)
            .map(s => (
              <tr key={s.id}>
                <td style={{ padding: 8, borderBottom: "1px solid #111" }}>
                  <b>{s.label}</b> <span style={{ opacity: 0.7 }}>({s.id})</span>
                </td>
                <td style={{ textAlign: "center", padding: 8, borderBottom: "1px solid #111" }}>{cell(s.payouts?.["3"])}</td>
                <td style={{ textAlign: "center", padding: 8, borderBottom: "1px solid #111" }}>{cell(s.payouts?.["4"])}</td>
                <td style={{ textAlign: "center", padding: 8, borderBottom: "1px solid #111" }}>{cell(s.payouts?.["5"])}</td>
              </tr>
            ))}
        </tbody>
      </table>

      <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>Scatter / Bonus</div>
        <div>
          <b>{scatter?.label ?? "BONUS"}</b> triggers Free Spins at{" "}
          <b>{cfg.bonuses.freeSpins.count}+</b> and pays:
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
          <div style={{ border: "1px solid #222", borderRadius: 10, padding: "6px 10px" }}>3: {cell(scatter?.scatterPayouts?.["3"])}</div>
          <div style={{ border: "1px solid #222", borderRadius: 10, padding: "6px 10px" }}>4: {cell(scatter?.scatterPayouts?.["4"])}</div>
          <div style={{ border: "1px solid #222", borderRadius: 10, padding: "6px 10px" }}>5: {cell(scatter?.scatterPayouts?.["5"])}</div>
        </div>
      </div>

      <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>Wild Rules</div>
        <div><b>{wild?.label ?? "Wild"}</b> substitutes on paylines.</div>
        <div>
          Expanding wild chance: <b>{(cfg.wildFeatures.expandingWildChance * 100).toFixed(1)}%</b>
        </div>
        <div>
          Wild multiplier: <b>{cfg.wildFeatures.wildMultiplier}x</b> ({cfg.wildFeatures.wildMultiplierMode})
        </div>
        <div>
          Sticky wilds in Free Spins: <b>{cfg.wildFeatures.stickyWildsInFreeSpins ? "ON" : "OFF"}</b>
        </div>
      </div>

      <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>Caps / Targets</div>
        <div>RTP target: <b>{((cfg.rtpTarget ?? 0) * 100).toFixed(2)}%</b></div>
        <div>Max win cap: <b>{cfg.maxWinMultiplier ?? 0}x</b> Total Bet</div>
      </div>
    </div>
  );
}
