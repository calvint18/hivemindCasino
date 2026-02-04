import React, { useEffect, useMemo, useState } from "react";
import SlotGrid from "./components/SlotGrid";
import WeightsEditor from "./components/WeightsEditor";
import ConfigPanel from "./components/ConfigPanel";
import BetControls from "./components/BetControls";
import Paytable from "./components/Paytable";

import type {
  BallBonusCollectResult,
  BallBonusState,
  Grid,
  LombardyState,
  SimStats,
  SlotConfig,
  SpinEnvelope,
  SpinResult
} from "./types";

import {
  collectBallBonus,
  getConfig,
  lombardyStep,
  saveConfig,
  simulate,
  spin,
  stepBallBonus
} from "./api";

function buildHighlightsFromSpin(cfg: SlotConfig, spinRes: SpinResult | null): Set<string> {
  const set = new Set<string>();
  if (!spinRes) return set;

  for (const w of spinRes.lineWins) {
    const coords = cfg.paylines[w.paylineIndex];
    for (let i = 0; i < w.count; i++) {
      const [reel, row] = coords[i];
      set.add(`${reel},${row}`);
    }
  }
  return set;
}

function highlightBalls(grid: Grid, ballId: string): Set<string> {
  const set = new Set<string>();
  for (let r = 0; r < grid.length; r++) {
    for (let row = 0; row < grid[r].length; row++) {
      if (grid[r][row].symbolId === ballId) set.add(`${r},${row}`);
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
  const [spinEnv, setSpinEnv] = useState<SpinEnvelope | null>(null);

  // Most recent spin result used to render line highlights + counts for the current grid
  const [lastSpin, setLastSpin] = useState<SpinResult | null>(null);

  // One grid rendered for both normal + bonus modes
  const [displayGrid, setDisplayGrid] = useState<Grid | null>(null);

  // Live Hold-&-Spin state driven by button
  const [ballState, setBallState] = useState<BallBonusState | null>(null);

  // Lombardy (Joker) free spins queue
  const [lombardy, setLombardy] = useState<LombardyState | null>(null);

  // After collect, keep the board frozen, but show collected summary
  const [collected, setCollected] = useState<BallBonusCollectResult | null>(null);

  const [simSpins, setSimSpins] = useState<number>(100000);
  const [simStats, setSimStats] = useState<SimStats | null>(null);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    getConfig()
      .then((c) => setCfg(c))
      .catch((e: unknown) => setStatus(String(e)));
  }, []);

  const symbolSummary = useMemo(() => {
    if (!cfg) return "";
    const wild = cfg.symbols.find((s) => s.isWild)?.id ?? "—";
    const scatter = cfg.bonuses.freeSpins.triggerSymbol;
    const ball = cfg.bonuses.ballBonus.triggerSymbol;
    const lomb = cfg.bonuses.lombardy?.triggerSymbol ?? "JOKER";
    const mode = cfg.mode ?? "weights";
    return `Mode: ${mode} | Wild: ${wild} | Scatter: ${scatter} | Ball: ${ball} | Lombardy: ${lomb}`;
  }, [cfg]);

  const spinButtonLabel = useMemo(() => {
    if (ballState) return ballState.isComplete ? "COLLECT" : `RESPIN (${ballState.respinsLeft})`;
    if (lombardy) return `FREE SPIN (${lombardy.spinsLeft})`;
    return "SPIN";
  }, [ballState, lombardy]);

  const gridTitle = useMemo(() => {
    if (!cfg) return "";
    if (ballState) {
      if (ballState.isComplete) return "💰 Money Ball Bonus COMPLETE — press COLLECT";
      return `💰 Money Ball Bonus — Respins left: ${ballState.respinsLeft} (Running: $${ballState.runningPayout.toFixed(2)})`;
    }
    if (lombardy) return `🏆 Lombardy Bonus — Free Spins left: ${lombardy.spinsLeft}`;
    if (collected) {
      return `✅ Collected $${collected.payoutApplied.toFixed(2)} (raw $${collected.payout.toFixed(2)})`;
    }
    return "Spin (winning cells highlighted)";
  }, [cfg, ballState, lombardy, collected]);

  const highlights = useMemo(() => {
    if (!cfg) return new Set<string>();

    // During ball bonus: highlight balls
    if (ballState?.locked) return highlightBalls(ballState.locked, cfg.bonuses.ballBonus.triggerSymbol);

    // After collect: keep highlighting balls on frozen grid
    if (displayGrid && collected) return highlightBalls(displayGrid, cfg.bonuses.ballBonus.triggerSymbol);

    // Otherwise: highlight the most recent line wins
    return buildHighlightsFromSpin(cfg, lastSpin);
  }, [cfg, ballState, displayGrid, collected, lastSpin]);

  async function handleSpinButton() {
    if (!cfg) return;

    // --------------------------------
    // 1) BALL BONUS MODE
    // --------------------------------
    if (ballState) {
      // COLLECT must NOT step/spin and must NOT change displayGrid
      if (ballState.isComplete) {
        try {
          setStatus("Collecting…");

          const res = await collectBallBonus(
            ballState.locked,
            spinEnv?.totalWin ?? 0,
            spinEnv?.totalBet ?? 0,
            cfg
          );

          setCollected(res);
          setBallState(null);

          // Update totals shown
          setSpinEnv((prev) => (prev ? { ...prev, totalWin: res.finalTotalWin, cap: res.cap } : prev));

          setStatus("");
        } catch (e: unknown) {
          setStatus(String(e));
        }
        return;
      }

      // RESPIN
      try {
        setStatus("Respin…");
        const next = await stepBallBonus(ballState, cfg);
        setBallState(next);
        setDisplayGrid(next.locked);
        setStatus("");
      } catch (e: unknown) {
        setStatus(String(e));
      }
      return;
    }

    // --------------------------------
    // 2) LOMBARDY MODE
    // --------------------------------
    if (lombardy) {
      try {
        setStatus("Free spin…");

        const resp = await lombardyStep(
          lombardy,
          spinEnv?.totalWin ?? 0,
          spinEnv?.totalBet ?? 0,
          cfg
        );

        // Show this free spin grid + line highlights
        setLastSpin(resp.spin);
        setDisplayGrid(resp.spin.grid);

        // Update running total + cap
        setSpinEnv((prev) => (prev ? { ...prev, totalWin: resp.totalWin, cap: resp.cap } : prev));

        // Update queue (retrigger is already included in resp.state.spinsLeft)
        setLombardy(resp.state.spinsLeft > 0 ? resp.state : null);

        // If ball bonus triggers during lombardy, interrupt lombardy and start ball
        if (resp.ballBonusStart) {
          setBallState(resp.ballBonusStart);
          setDisplayGrid(resp.ballBonusStart.locked);
        }

        // Status message (optional)
        if (resp.awardedSpins > 0) {
          setStatus(`Lombardy retrigger! +${resp.awardedSpins} spins ✅`);
          setTimeout(() => setStatus(""), 900);
        } else {
          setStatus("");
        }
      } catch (e: unknown) {
        setStatus(String(e));
      }
      return;
    }

    // --------------------------------
    // 3) NORMAL SPIN MODE
    // --------------------------------
    try {
      setStatus("Spinning…");
      const r = await spin(cfg);

      setSpinEnv(r);
      setCollected(null);

      // Show base grid + line highlights
      setLastSpin(r.base);
      setDisplayGrid(r.base.grid);

      // Start Lombardy queue if triggered
      setLombardy(r.lombardyStart ?? null);

      // Start ball bonus if triggered (takes over the board)
      if (r.ballBonusStart) {
        setBallState(r.ballBonusStart);
        setDisplayGrid(r.ballBonusStart.locked);
      } else {
        setBallState(null);
      }

      setStatus("");
    } catch (e: unknown) {
      setStatus(String(e));
    }
  }

  if (!cfg) {
    return (
      <div style={{ padding: 20, color: "white", background: "#000", minHeight: "100vh" }}>
        Loading… {status}
      </div>
    );
  }

  return (
    <div style={{ padding: 20, background: "#000", color: "white", minHeight: "100vh" }}>
      <h1 style={{ marginTop: 0 }}>Super Bowl Slot — Odds Lab</h1>
      <div style={{ opacity: 0.8, marginBottom: 16 }}>{symbolSummary}</div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16, alignItems: "start" }}>
        {/* LEFT */}
        <div style={{ display: "grid", gap: 16 }}>
          <BetControls cfg={cfg} onChange={setCfg} />

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button onClick={handleSpinButton} style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 900 }}>
              {spinButtonLabel}
            </button>

            <button
              onClick={async () => {
                setStatus("Saving config…");
                try {
                  await saveConfig(cfg);
                  setStatus("Saved ✅");
                  setTimeout(() => setStatus(""), 800);
                } catch (e: unknown) {
                  setStatus(String(e));
                }
              }}
              style={{ padding: "10px 14px", borderRadius: 10, fontWeight: 800 }}
            >
              Save Odds
            </button>

            <div style={{ opacity: 0.8 }}>{status}</div>
          </div>

          {displayGrid ? (
            <>
              <SlotGrid cfg={cfg} grid={displayGrid} title={gridTitle} highlights={highlights} />

              <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
                <div style={{ fontWeight: 900 }}>Round Summary</div>

                <div>Total Bet: <b>${(spinEnv?.totalBet ?? 0).toFixed(2)}</b></div>
                <div>Total Win: <b>${(spinEnv?.totalWin ?? 0).toFixed(2)}</b></div>

                {spinEnv?.cap?.applied && (
                  <div style={{ marginTop: 6, color: "#f5c542", fontWeight: 900 }}>
                    CAPPED: was ${spinEnv.cap.originalTotal.toFixed(2)} → max ${spinEnv.cap.maxAllowed.toFixed(2)}
                  </div>
                )}

                {!ballState && lastSpin && (
                  <div style={{ marginTop: 8 }}>
                    <div>Line wins: ${lastSpin.lineWinTotal.toFixed(2)}</div>
                    <div>Scatter win: ${lastSpin.scatterWin.toFixed(2)} (scatters: {lastSpin.scatterCount})</div>
                    <div>Ball count: {lastSpin.ballCount} {lastSpin.triggeredBallBonus ? "✅" : ""}</div>

                    {typeof lastSpin.lombardyCount === "number" && (
                      <div>Jokers: {lastSpin.lombardyCount} {lastSpin.triggeredLombardyBonus ? "🏆" : ""}</div>
                    )}
                  </div>
                )}

                {lombardy && !ballState && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontWeight: 900 }}>🏆 Lombardy Bonus</div>
                    <div>Free spins left: <b>{lombardy.spinsLeft}</b></div>
                    <div style={{ opacity: 0.85 }}>Wild boost: {cfg.bonuses.lombardy.wildBoostFactor}x</div>
                  </div>
                )}

                {ballState && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontWeight: 900 }}>💰 Money Ball Bonus</div>
                    <div>Respins left: <b>{ballState.respinsLeft}</b></div>
                    <div>New balls this respin: <b>{ballState.newBallsThisSpin}</b></div>
                    <div>Running: <b>${ballState.runningPayout.toFixed(2)}</b></div>
                    {ballState.isComplete && (
                      <div style={{ marginTop: 8, fontWeight: 900 }}>
                        ✅ Bonus complete — press <b>COLLECT</b>.
                      </div>
                    )}
                  </div>
                )}

                {collected && !ballState && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontWeight: 900 }}>Collected</div>
                    <div>Bonus payout applied: <b>${collected.payoutApplied.toFixed(2)}</b></div>
                    <div style={{ opacity: 0.85 }}>Raw bonus payout: ${collected.payout.toFixed(2)}</div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ opacity: 0.75 }}>Click SPIN to start.</div>
          )}

          {/* Simulation */}
          <div style={{ border: "1px solid #333", borderRadius: 12, padding: 12 }}>
            <div style={{ fontWeight: 900, marginBottom: 8 }}>Simulation / Odds Monitoring</div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <input
                type="number"
                value={simSpins}
                min={1000}
                step={1000}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSimSpins(Number(e.target.value))}
                style={{ width: 140 }}
              />

              <button
                onClick={async () => {
                  setStatus("Simulating…");
                  try {
                    const s = await simulate(simSpins, cfg);
                    setSimStats(s);
                    setStatus("");
                  } catch (e: unknown) {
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
                    const factor = current > 0 ? target / current : 1;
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
              <div style={{ display: "grid", gap: 6 }}>
                <div>Spins: {simStats.spins.toLocaleString()}</div>
                <div>Total bet/spin: ${simStats.totalBetPerSpin.toFixed(2)}</div>
                <div><b>RTP:</b> {(simStats.rtp * 100).toFixed(2)}%</div>
                <div><b>Hit Rate:</b> {(simStats.hitRate * 100).toFixed(2)}%</div>
                <div>Free Spins triggers: {simStats.freeSpinsTriggers}</div>
                <div>Ball Bonus triggers: {simStats.ballBonusTriggers}</div>
                {typeof simStats.lombardyTriggers === "number" && (
                  <div>Lombardy triggers: {simStats.lombardyTriggers}</div>
                )}
                <div>Std dev (volatility): ${simStats.stdDevWin.toFixed(4)}</div>
                <div>Max win observed: ${simStats.maxWin.toFixed(2)}</div>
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
