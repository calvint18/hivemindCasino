import { useEffect, useMemo, useState } from "react";
import SlotGrid from "./components/SlotGrid";
import WeightsEditor from "./components/WeightsEditor";
import ConfigPanel from "./components/ConfigPanel";
import BetControls from "./components/BetControls";
import Paytable from "./components/Paytable";
import type { SimStats, SlotConfig, SpinEnvelope } from "./types";
import { getConfig, saveConfig, simulate, spin } from "./api";

function buildHighlights(cfg: SlotConfig, spinRes: SpinEnvelope | null): Set<string> {
  const set = new Set<string>();
  if (!spinRes) return set;

  for (const w of spinRes.base.lineWins) {
    const coords = cfg.paylines[w.paylineIndex];
    for (let i = 0; i < w.count; i++) {
      const [reel, row] = coords[i];
      set.add(`${reel},${row}`);
    }
  }
  return set;
}

function scalePayouts(cfg: SlotConfig, factor: number): SlotConfig {
  const next = structuredClone(cfg);

  for (const s of next.symbols) {
    if (s.payouts) {
      for (const k of ["3", "4", "5"] as const) {
        if (s.payouts[k] != null) s.payouts[k] = Math.max(0, Math.round(s.payouts[k] * factor));
      }
    }
    if (s.scatterPayouts) {
      for (const k of ["3", "4", "5"] as const) {
        if (s.scatterPayouts[k] != null) s.scatterPayouts[k] = Math.max(0, Math.round(s.scatterPayouts[k] * factor));
      }
    }
  }

  return next;
}

export default function App() {
  const [cfg, setCfg] = useState<SlotConfig | null>(null);
  const [spinRes, setSpinRes] = useState<SpinEnvelope | null>(null);
  const [simSpins, setSimSpins] = useState(100000);
  const [simStats, setSimStats] = useState<SimStats | null>(null);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    getConfig().then(setCfg).catch(e => setStatus(String(e)));
  }, []);

  const symbolSummary = useMemo(() => {
    if (!cfg) return "";
    const wild = cfg.symbols.find(s => s.isWild)?.id ?? "—";
    const scatter = cfg.bonuses.freeSpins.triggerSymbol;
    const ball = cfg.bonuses.ballBonus.triggerSymbol;
    const mode = cfg.mode ?? "weights";
    return `Mode: ${mode} | Wild: ${wild} | Scatter: ${scatter} | Ball: ${ball}`;
  }, [cfg]);

  const highlights = useMemo(() => (cfg ? buildHighlights(cfg, spinRes) : new Set<string>()), [cfg, spinRes]);

  if (!cfg) return <div style={{ padding: 20, color: "white", background: "#000", minHeight: "100vh" }}>Loading… {status}</div>;

  return (
    <div style={{ padding: 20, background: "#000", color: "white", minHeight: "100vh" }}>
      <h1 style={{ marginTop: 0 }}>Super Bowl Slot — Odds Lab</h1>
      <div style={{ opacity: 0.8, marginBottom: 16 }}>{symbolSummary}</div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16, alignItems: "start" }}>
        {/* LEFT */}
        <div style={{ display: "grid", gap: 16 }}>
          <BetControls cfg={cfg} onChange={setCfg} />

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button
              onClick={async () => {
                setStatus("Spinning…");
                try {
                  const r = await spin(cfg); // uses local config immediately
                  setSpinRes(r);
                  setStatus("");
                } catch (e) {
                  setStatus(String(e));
                }
              }}
              style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 800 }}
            >
              SPIN
            </button>

            <button
              onClick={async () => {
                setStatus("Saving config…");
                try {
                  await saveConfig(cfg);
                  setStatus("Saved ✅");
                  setTimeout(() => setStatus(""), 800);
                } catch (e) {
                  setStatus(String(e));
                }
              }}
              style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 800 }}
            >
              Save Odds
            </button>

            <div style={{ opacity: 0.8 }}>{status}</div>
          </div>

          {spinRes?.base?.grid ? (
            <>
              <SlotGrid cfg={cfg} grid={spinRes.base.grid} title="Base Spin (winning cells highlighted)" highlights={highlights} />

              <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
                <div style={{ fontWeight: 800 }}>Round Summary</div>
                <div>Total Bet: <b>${spinRes.totalBet.toFixed(2)}</b></div>
                <div>Total Win: <b>${spinRes.totalWin.toFixed(2)}</b></div>

                {spinRes.cap.applied && (
                  <div style={{ marginTop: 6, color: "#f5c542", fontWeight: 800 }}>
                    CAPPED: was ${spinRes.cap.originalTotal.toFixed(2)} → max ${spinRes.cap.maxAllowed.toFixed(2)}
                  </div>
                )}

                <div style={{ marginTop: 8 }}>
                  <div>Line wins: ${spinRes.base.lineWinTotal.toFixed(2)}</div>
                  <div>Scatter win: ${spinRes.base.scatterWin.toFixed(2)} (scatters: {spinRes.base.scatterCount})</div>
                  <div>Ball trigger count: {spinRes.base.ballCount} {spinRes.base.triggeredBallBonus ? "✅" : ""}</div>
                </div>

                <div style={{ marginTop: 10 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>Line wins (with wild multipliers)</div>
                  {spinRes.base.lineWins.length === 0 ? (
                    <div style={{ opacity: 0.7 }}>No line wins</div>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {spinRes.base.lineWins.map((w, i) => (
                        <li key={i}>
                          Payline {w.paylineIndex} — {w.symbolId} x{w.count} = ${w.payout.toFixed(2)}
                          {w.wildsUsed > 0 && (
                            <> (wilds {w.wildsUsed}, mult {w.multiplierApplied}x)</>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {spinRes.freeSpins && (
                <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
                  <div style={{ fontWeight: 800 }}>Free Spins Played: {spinRes.freeSpins.length}</div>
                  <div style={{ opacity: 0.8 }}>
                    Wild boost: {cfg.bonuses.freeSpins.wildBoostFactor}x, Sticky wilds: {cfg.wildFeatures.stickyWildsInFreeSpins ? "ON" : "OFF"}
                  </div>
                </div>
              )}

              {spinRes.ballBonus && (
                <SlotGrid
                  cfg={cfg}
                  grid={spinRes.ballBonus.locked}
                  title={`Ball Bonus (payout $${spinRes.ballBonus.payout.toFixed(2)})`}
                />
              )}
            </>
          ) : (
            <div style={{ opacity: 0.75 }}>Click SPIN to start.</div>
          )}

          {/* Simulation */}
          <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Simulation / Odds Monitoring</div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <input
                type="number"
                value={simSpins}
                min={1000}
                step={1000}
                onChange={(e) => setSimSpins(Number(e.target.value))}
                style={{ width: 140 }}
              />
              <button
                onClick={async () => {
                  setStatus("Simulating…");
                  try {
                    const s = await simulate(simSpins, cfg);
                    setSimStats(s);
                    setStatus("");
                  } catch (e) {
                    setStatus(String(e));
                  }
                }}
                style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 800 }}
              >
                Run Simulation
              </button>

              {simStats && (
                <button
                  onClick={() => {
                    const target = cfg.rtpTarget ?? 0.95;
                    const current = simStats.rtp;
                    const factor = current > 0 ? (target / current) : 1;
                    const next = scalePayouts(cfg, factor);
                    setCfg(next);
                    setStatus(`Scaled payouts by ~${factor.toFixed(3)} to chase target RTP`);
                    setTimeout(() => setStatus(""), 1200);
                  }}
                  style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 800 }}
                >
                  Auto-scale payouts → RTP target
                </button>
              )}
            </div>

            {simStats ? (
              <div style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "grid", gap: 6 }}>
                  <div>Spins: {simStats.spins.toLocaleString()}</div>
                  <div>Total bet/spin: ${simStats.totalBetPerSpin.toFixed(2)}</div>
                  <div><b>RTP:</b> {(simStats.rtp * 100).toFixed(2)}% (target {((cfg.rtpTarget ?? 0.95) * 100).toFixed(2)}%)</div>
                  <div><b>Hit Rate:</b> {(simStats.hitRate * 100).toFixed(2)}%</div>
                  <div>Free Spins triggers: {simStats.freeSpinsTriggers}</div>
                  <div>Ball Bonus triggers: {simStats.ballBonusTriggers}</div>
                  <div>Std dev (volatility): ${simStats.stdDevWin.toFixed(4)}</div>
                  <div>Max win observed: ${simStats.maxWin.toFixed(2)}</div>
                </div>

                <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
                  <div style={{ fontWeight: 800, marginBottom: 6 }}>Percentiles (x total bet)</div>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap", opacity: 0.9 }}>
                    {Object.entries(simStats.percentiles).map(([k, v]) => (
                      <div key={k} style={{ padding: "6px 10px", border: "1px solid #222", borderRadius: 10 }}>
                        {k}: <b>{v.toFixed(2)}x</b>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
                  <div style={{ fontWeight: 800, marginBottom: 6 }}>Win distribution</div>
                  <div style={{ display: "grid", gap: 6 }}>
                    {simStats.buckets.map(b => (
                      <div key={b.label} style={{ display: "flex", justifyContent: "space-between", border: "1px solid #222", borderRadius: 10, padding: "6px 10px" }}>
                        <span>{b.label}</span>
                        <span style={{ opacity: 0.9 }}>{(b.prob * 100).toFixed(2)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ opacity: 0.7 }}>Run a simulation to see RTP / volatility / bonus frequency.</div>
            )}
          </div>

          <Paytable cfg={cfg} />
        </div>

        {/* RIGHT */}
        <div style={{ display: "grid", gap: 16 }}>
          <ConfigPanel cfg={cfg} setCfg={setCfg} setStatus={setStatus} />
          <WeightsEditor cfg={cfg} onChange={setCfg} />
        </div>
      </div>
    </div>
  );
}
