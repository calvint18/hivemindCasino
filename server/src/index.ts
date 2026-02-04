import express from "express";
import cors from "cors";
import { defaultConfig } from "./defaultConfig";
import { collectBallBonus, startBallBonus, stepBallBonus, spinOnce } from "./engine";
import { simulate } from "./sim";
import type { CapInfo, SlotConfig, SpinEnvelope } from "./types";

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

// For UI presets (optional)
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
 * - Produces a base spin (+ optional free spins)
 * - If Ball Bonus is triggered, it DOES NOT auto-run it.
 *   Instead it returns ballBonusStart (locked grid + respinsLeft etc.)
 *   so the client can drive /api/ballbonus/step with the same SPIN button.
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

  // If base triggers Ball Bonus, start it and skip auto-playing free spins (bonus takes priority).
  if (base.triggeredBallBonus) {
    envelope.ballBonusStart = startBallBonus(cfg, rng, base.grid);
  } else if (base.triggeredFreeSpins) {
    // Free spins (auto-play), but if Ball Bonus triggers during FS, interrupt and return the bonus start.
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
    }
  }

  // Max win cap
  const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
  const capMaxAllowed = maxWinMultiplier > 0 ? maxWinMultiplier * base.totalBet : Infinity;

  const cap: CapInfo = {
    applied: false,
    maxAllowed: capMaxAllowed,
    originalTotal: totalWin
  };

  // ✅ If a Ball Bonus is pending, DO NOT cap yet (final total unknown).
  // The /api/ballbonus/collect endpoint will apply the cap across the whole round.
  if (!envelope.ballBonusStart && maxWinMultiplier > 0 && totalWin > capMaxAllowed) {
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

/** Live Hold-&-Spin endpoints */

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

app.listen(8080, () => {
  console.log("API running on http://localhost:8080");
});
