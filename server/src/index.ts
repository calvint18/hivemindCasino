import express from "express";
import cors from "cors";
import { defaultConfig } from "./defaultConfig";
import { collectBallBonus, startBallBonus, stepBallBonus, spinOnce } from "./engine";
import { simulate } from "./sim";
import type { CapInfo, LombardyState, LombardyStepResponse, SlotConfig, SpinEnvelope } from "./types";

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const rng = () => Math.random();

let currentConfig: SlotConfig = structuredClone(defaultConfig);

app.get("/api/config", (_req, res) => res.json(currentConfig));

app.post("/api/config", (req, res) => {
  currentConfig = req.body as SlotConfig;
  res.json({ ok: true });
});

// presets (optional)
app.get("/api/presets", (_req, res) => {
  res.json({ names: ["balanced"] });
});
app.post("/api/presets/:name", (req, res) => {
  const name = req.params.name;
  if (name !== "balanced") return res.status(404).json({ error: "Unknown preset" });
  currentConfig = structuredClone(defaultConfig);
  res.json(currentConfig);
});

/**
 * /api/spin
 * - Base spin (+ optional auto scatter-free-spins)
 * - If Ball bonus triggers -> returns ballBonusStart
 * - If Lombardy triggers -> returns lombardyStart (6 free spins queued)
 */
app.post("/api/spin", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;

  const base = spinOnce(cfg, rng);
  let totalWin = base.spinWin;

  const envelope: SpinEnvelope = {
    base,
    totalWin,
    totalBet: base.totalBet,
    cap: { applied: false, maxAllowed: Infinity, originalTotal: totalWin }
  };

  // Start ball bonus if triggered (do NOT auto-run)
  if (base.triggeredBallBonus) {
    envelope.ballBonusStart = startBallBonus(cfg, rng, base.grid);
  }

  // Start Lombardy queue if triggered
  if (base.triggeredLombardyBonus) {
    envelope.lombardyStart = { spinsLeft: cfg.bonuses.lombardy.spins };
  }

  // Only auto-play scatter free spins if no other live bonus is pending
  const blockAuto =
    !!envelope.ballBonusStart || !!envelope.lombardyStart;

  if (!blockAuto && base.triggeredFreeSpins) {
    envelope.freeSpins = [];
    let sticky: boolean[][] | undefined = undefined;

    for (let i = 0; i < cfg.bonuses.freeSpins.spins; i++) {
      const fr = spinOnce(cfg, rng, { freeSpin: true, stickyMask: sticky });
      sticky = fr.stickyWildMask;

      envelope.freeSpins.push(fr);
      totalWin += fr.spinWin;

      if (fr.triggeredBallBonus) {
        envelope.ballBonusStart = startBallBonus(cfg, rng, fr.grid);
        break;
      }
      if (fr.triggeredLombardyBonus) {
        envelope.lombardyStart = { spinsLeft: cfg.bonuses.lombardy.spins };
        break;
      }
    }
  }

  // Cap logic
  const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
  const capMaxAllowed = maxWinMultiplier > 0 ? maxWinMultiplier * base.totalBet : Infinity;

  const cap: CapInfo = {
    applied: false,
    maxAllowed: capMaxAllowed,
    originalTotal: totalWin
  };

  // If live bonus pending, cap later during /collect or /lombardy steps
  if (!envelope.ballBonusStart && !envelope.lombardyStart && maxWinMultiplier > 0 && totalWin > capMaxAllowed) {
    cap.applied = true;
    totalWin = capMaxAllowed;
  }

  envelope.totalWin = totalWin;
  envelope.cap = cap;

  res.json(envelope);
});

app.post("/api/simulate", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;
  const spins = Math.max(1, Math.min(2_000_000, Number(req.body?.spins ?? 100000)));
  res.json(simulate(cfg, rng, spins));
});

// Ball bonus endpoints (already live)
app.post("/api/ballbonus/start", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;
  const triggerGrid = req.body?.triggerGrid;
  if (!triggerGrid) return res.status(400).json({ error: "Missing triggerGrid" });
  return res.json(startBallBonus(cfg, rng, triggerGrid));
});

app.post("/api/ballbonus/step", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;
  const state = req.body?.state;
  if (!state) return res.status(400).json({ error: "Missing state" });
  return res.json(stepBallBonus(cfg, rng, state));
});

app.post("/api/ballbonus/collect", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;
  const locked = req.body?.locked;
  const roundWinSoFar = Number(req.body?.roundWinSoFar ?? 0);
  const totalBet = Number(req.body?.totalBet ?? 0);

  if (!locked) return res.status(400).json({ error: "Missing locked grid" });

  return res.json(collectBallBonus(cfg, rng, locked, roundWinSoFar, totalBet));
});

/**
 * Lombardy bonus step:
 * - consumes 1 free spin
 * - spins with boosted wild odds
 * - retrigger adds +6 spins
 * - can also trigger Ball Bonus and return ballBonusStart (client should pause Lombardy and play ball bonus)
 */
app.post("/api/lombardy/step", (req, res) => {
  const cfg: SlotConfig = (req.body?.config as SlotConfig) ?? currentConfig;
  const state = req.body?.state as LombardyState | undefined;

  const roundWinSoFar = Number(req.body?.roundWinSoFar ?? 0);
  const totalBet = Number(req.body?.totalBet ?? 0);

  if (!state || typeof state.spinsLeft !== "number") {
    return res.status(400).json({ error: "Missing state" });
  }
  if (state.spinsLeft <= 0) {
    return res.status(400).json({ error: "No Lombardy spins left" });
  }

  const spinRes = spinOnce(cfg, rng, {
    freeSpin: true,
    stickyMask: state.stickyMask,
    wildBoostFactor: cfg.bonuses.lombardy.wildBoostFactor
  });

  // consume 1 spin
  let spinsLeft = state.spinsLeft - 1;

  // retrigger adds +6
  let awardedSpins = 0;
  if (spinRes.triggeredLombardyBonus) {
    awardedSpins = cfg.bonuses.lombardy.spins;
    spinsLeft += awardedSpins;
  }

  const nextState: LombardyState = {
    spinsLeft,
    stickyMask: spinRes.stickyWildMask
  };

  // apply cap incrementally
  const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
  const maxAllowed = maxWinMultiplier > 0 ? maxWinMultiplier * totalBet : Infinity;
  const originalTotal = roundWinSoFar + spinRes.spinWin;

  let totalWin = originalTotal;
  let applied = false;

  if (maxWinMultiplier > 0 && totalWin > maxAllowed) {
    applied = true;
    totalWin = maxAllowed;
  }

  const creditedSpinWin = Math.max(0, totalWin - roundWinSoFar);

  const cap: CapInfo = {
    applied,
    maxAllowed,
    originalTotal
  };

  // Ball bonus can interrupt Lombardy
  const out: LombardyStepResponse = {
    spin: spinRes,
    state: nextState,
    awardedSpins,
    creditedSpinWin,
    totalWin,
    cap
  };

  if (spinRes.triggeredBallBonus) {
    out.ballBonusStart = startBallBonus(cfg, rng, spinRes.grid);
  }

  res.json(out);
});

app.listen(8080, () => {
  console.log("API running on http://localhost:8080");
});
