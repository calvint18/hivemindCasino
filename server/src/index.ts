import express from "express";
import cors from "cors";
import { defaultConfig } from "./defaultConfig";
import { runBallBonus, spinOnce } from "./engine";
import { simulate } from "./sim";
import { CapInfo, SlotConfig, SpinEnvelope } from "./types";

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

// For UI presets (optional; keep simple)
app.get("/api/presets", (_req, res) => {
  res.json({ names: ["balanced"] });
});
app.post("/api/presets/:name", (req, res) => {
  const name = req.params.name;
  if (name !== "balanced") return res.status(404).json({ error: "Unknown preset" });
  currentConfig = structuredClone(defaultConfig);
  res.json(currentConfig);
});

// IMPORTANT: allow one-off config override in request body: { config?: SlotConfig }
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

  // Free spins
  if (base.triggeredFreeSpins) {
    envelope.freeSpins = [];
    let sticky: boolean[][] | undefined = undefined;

    for (let i = 0; i < cfg.bonuses.freeSpins.spins; i++) {
      const fr = spinOnce(cfg, rng, { freeSpin: true, stickyMask: sticky });
      sticky = fr.stickyWildMask;

      envelope.freeSpins.push(fr);
      totalWin += fr.spinWin;

      if (fr.triggeredBallBonus) {
        const bb = runBallBonus(cfg, rng);
        envelope.ballBonus = bb;
        totalWin += bb.payout;
      }
    }
  }

  // Ball bonus from base spin
  if (base.triggeredBallBonus) {
    const bb = runBallBonus(cfg, rng);
    envelope.ballBonus = bb;
    totalWin += bb.payout;
  }

  // Max win cap (whole round)
  const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
  const cap: CapInfo = {
    applied: false,
    maxAllowed: Infinity,
    originalTotal: totalWin
  };

  if (maxWinMultiplier > 0) {
    const maxAllowed = maxWinMultiplier * base.totalBet;
    cap.maxAllowed = maxAllowed;
    if (totalWin > maxAllowed) {
      cap.applied = true;
      totalWin = maxAllowed;
    }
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

app.listen(8080, () => {
  console.log("API running on http://localhost:8080");
});
