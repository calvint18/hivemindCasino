import type {
  BallBonusCollectResult,
  BallBonusResult,
  BallBonusState,
  Cell,
  Grid,
  LineWin,
  SlotConfig,
  SpinResult,
  SymbolDef
} from "./types";

function randInt(rng: () => number, n: number) {
  return Math.floor(rng() * n);
}

function weightedPickKey(rng: () => number, weights: Record<string, number>): string {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

function weightedPickIndex(rng: () => number, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function symbolMap(cfg: SlotConfig): Record<string, SymbolDef> {
  return Object.fromEntries(cfg.symbols.map((s) => [s.id, s]));
}

function rollBallValue(rng: () => number, def: SymbolDef): number {
  const min = def.ballValue?.min ?? 1;
  const max = def.ballValue?.max ?? 1;
  return min + randInt(rng, max - min + 1);
}

function getBetting(cfg: SlotConfig) {
  const denom = cfg.betting?.denom ?? 1;
  const betPerLine = cfg.betting?.betPerLine ?? 1;
  const enabledPaylines = cfg.betting?.enabledPaylines?.length
    ? cfg.betting.enabledPaylines
    : cfg.paylines.map((_, i) => i);

  const totalBet = denom * betPerLine * enabledPaylines.length;
  return { denom, betPerLine, enabledPaylines, totalBet };
}

function pickFromStrip(
  strip: string[],
  rng: () => number,
  opts?: { wildId?: string; wildBoostFactor?: number; freeSpin?: boolean }
) {
  if (!strip.length) throw new Error("Empty strip");
  if (!opts?.freeSpin || !opts.wildId || !opts.wildBoostFactor || opts.wildBoostFactor <= 1) {
    return randInt(rng, strip.length);
  }
  const weights = strip.map((sym) => (sym === opts.wildId ? opts.wildBoostFactor! : 1));
  return weightedPickIndex(rng, weights);
}

function cloneMask(reels: number, rows: number, src?: boolean[][]): boolean[][] {
  if (!src) return Array.from({ length: reels }, () => Array.from({ length: rows }, () => false));
  return src.map((col) => col.slice());
}

function cloneGrid(g: Grid): Grid {
  return g.map((col) => col.map((c) => ({ ...c })));
}

function emptyLockedGrid(cfg: SlotConfig): Grid {
  return Array.from({ length: cfg.reels }, () =>
    Array.from({ length: cfg.rows }, () => ({ symbolId: "EMPTY" }))
  );
}

function sumBallUnits(grid: Grid): number {
  let units = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let row = 0; row < grid[r].length; row++) {
      units += grid[r][row].ballValue ?? 0;
    }
  }
  return units;
}

/** ---------------------------
 *  Base spin
 *  ---------------------------
 */
export function spinOnce(
  cfg: SlotConfig,
  rng: () => number,
  opts?: { freeSpin?: boolean; stickyMask?: boolean[][]; wildBoostFactor?: number }
): SpinResult {
  const sm = symbolMap(cfg);
  const wildId = cfg.symbols.find((s) => s.isWild)?.id;
  const { denom, betPerLine, enabledPaylines, totalBet } = getBetting(cfg);

  const mode = cfg.mode ?? "weights";

  // ✅ Allow custom wild boost (Lombardy bonus uses this)
  const wildBoost =
    opts?.wildBoostFactor ?? cfg.bonuses.freeSpins.wildBoostFactor;

  // Lombardy (Joker) trigger symbol
  const lombardyId = cfg.bonuses?.lombardy?.triggerSymbol; // e.g. "JOKER"

  // --- Generate grid ---
  let grid: Grid = Array.from({ length: cfg.reels }, (_, reelIndex) => {
    const col: Cell[] = [];

    if (mode === "strips" && cfg.reelStrips?.[reelIndex]?.length) {
      const strip = cfg.reelStrips[reelIndex];
      const stop = pickFromStrip(strip, rng, {
        freeSpin: !!opts?.freeSpin,
        wildId,
        wildBoostFactor: wildBoost
      });

      for (let row = 0; row < cfg.rows; row++) {
        const sym = strip[(stop + row) % strip.length];
        const def = sm[sym];
        if (!def) throw new Error(`Unknown symbol in strip: ${sym}`);
        const cell: Cell = { symbolId: sym };
        if (def.isBall) cell.ballValue = rollBallValue(rng, def);
        col.push(cell);
      }
    } else {
      // weights mode
      const baseWeights = cfg.reelWeights[reelIndex];
      const weights = { ...baseWeights };

      if (opts?.freeSpin && wildId && weights[wildId] != null && wildBoost > 1) {
        weights[wildId] = weights[wildId] * wildBoost;
      }

      for (let row = 0; row < cfg.rows; row++) {
        const picked = weightedPickKey(rng, weights);
        const def = sm[picked];
        if (!def) throw new Error(`Unknown symbol: ${picked}`);
        const cell: Cell = { symbolId: picked };
        if (def.isBall) cell.ballValue = rollBallValue(rng, def);
        col.push(cell);
      }
    }

    return col;
  });

  // --- Expanding wilds ---
  if (wildId && cfg.wildFeatures.expandingWildChance > 0) {
    for (let r = 0; r < cfg.reels; r++) {
      const hasWild = grid[r].some((c) => c.symbolId === wildId);
      if (hasWild && rng() < cfg.wildFeatures.expandingWildChance) {
        for (let row = 0; row < cfg.rows; row++) {
          grid[r][row] = { symbolId: wildId };
        }
      }
    }
  }

  // --- Sticky wilds (free spins) ---
  let stickyWildMaskOut: boolean[][] | undefined = undefined;
  if (opts?.freeSpin && cfg.wildFeatures.stickyWildsInFreeSpins && wildId) {
    const mask = cloneMask(cfg.reels, cfg.rows, opts.stickyMask);

    // Apply old sticky first
    for (let r = 0; r < cfg.reels; r++) {
      for (let row = 0; row < cfg.rows; row++) {
        if (mask[r][row]) grid[r][row] = { symbolId: wildId };
      }
    }

    // Update mask with any wilds from this spin
    for (let r = 0; r < cfg.reels; r++) {
      for (let row = 0; row < cfg.rows; row++) {
        if (grid[r][row].symbolId === wildId) mask[r][row] = true;
      }
    }

    stickyWildMaskOut = mask;
  }

  // --- Count scatters/balls/jokers ---
  let scatterCount = 0;
  let ballCount = 0;
  let lombardyCount = 0;

  for (let r = 0; r < cfg.reels; r++) {
    for (let row = 0; row < cfg.rows; row++) {
      const id = grid[r][row].symbolId;
      const def = sm[id];
      if (def?.isScatter) scatterCount++;
      if (def?.isBall) ballCount++;
      if (lombardyId && id === lombardyId) lombardyCount++;
    }
  }

  // --- Scatter pay ---
  let scatterWin = 0;
  const scatterId = cfg.bonuses.freeSpins.triggerSymbol;
  const scatterDef = sm[scatterId];

  if (scatterDef?.scatterPayouts && scatterCount >= 3) {
    const mult =
      scatterDef.scatterPayouts[String(Math.min(5, scatterCount)) as "3" | "4" | "5"] ?? 0;

    const paysOn = cfg.scatterPaysOn ?? "totalBet";
    const base = paysOn === "totalBet" ? totalBet : denom * betPerLine;
    scatterWin = mult * base;
  }

  // --- Line evaluation ---
  const lineWins: LineWin[] = [];
  const wildDef = wildId ? sm[wildId] : undefined;

  for (const paylineIndex of enabledPaylines) {
    const coords = cfg.paylines[paylineIndex];
    if (!coords) continue;

    // choose first non-wild regular symbol as target
    let target: SymbolDef | undefined;
    for (const [reel, row] of coords) {
      const def = sm[grid[reel][row].symbolId];
      if (!def) continue;

      // ✅ specials don't define the target
      if (def.isScatter || def.isBall) continue;
      if (lombardyId && def.id === lombardyId) continue;
      if (def.isWild) continue;

      target = def;
      break;
    }

    if (!target && wildDef?.payouts) target = wildDef;
    if (!target?.payouts) continue;

    let count = 0;
    let wildsUsed = 0;

    for (const [reel, row] of coords) {
      const def = sm[grid[reel][row].symbolId];
      if (!def) break;

      // ✅ specials break the line
      if (def.isScatter || def.isBall) break;
      if (lombardyId && def.id === lombardyId) break;

      const isWild = !!wildId && def.id === wildId;

      const matches =
        def.id === target.id ||
        isWild ||
        (target.isWild && def.isWild);

      if (!matches) break;

      count++;
      if (isWild) wildsUsed++;
    }

    if (count >= 3) {
      const mult = target.payouts[String(count) as "3" | "4" | "5"] ?? 0;

      let multiplierApplied = 1;
      const wf = cfg.wildFeatures;

      if (wf.wildMultiplier > 1 && wildsUsed > 0) {
        multiplierApplied =
          wf.wildMultiplierMode === "perWild"
            ? Math.pow(wf.wildMultiplier, wildsUsed)
            : wf.wildMultiplier;
      }

      const payout = mult * denom * betPerLine * multiplierApplied;

      if (payout > 0) {
        lineWins.push({
          paylineIndex,
          symbolId: target.id,
          count,
          payout,
          wildsUsed,
          multiplierApplied
        });
      }
    }
  }

  const lineWinTotal = lineWins.reduce((s, w) => s + w.payout, 0);
  const spinWin = lineWinTotal + scatterWin;

  const lombardyCfg = cfg.bonuses?.lombardy;
  const triggeredLombardyBonus =
    !!lombardyCfg && !!lombardyId && lombardyCount >= lombardyCfg.count;

  return {
    grid,
    lineWins,
    lineWinTotal,
    scatterWin,
    spinWin,
    scatterCount,
    ballCount,
    totalBet,
    triggeredFreeSpins: scatterCount >= cfg.bonuses.freeSpins.count,
    triggeredBallBonus: ballCount >= cfg.bonuses.ballBonus.count,
    stickyWildMask: stickyWildMaskOut,

    // ✅ Lombardy (3 Jokers) trigger support
    lombardyCount,
    triggeredLombardyBonus
  };
}

/** ---------------------------
 *  LIVE Hold-&-Spin (for endpoints)
 *  ---------------------------
 */
export function startBallBonus(cfg: SlotConfig, rng: () => number, triggerGrid: Grid): BallBonusState {
  const sm = symbolMap(cfg);
  const ballId = cfg.bonuses.ballBonus.triggerSymbol;
  const ballDef = sm[ballId];
  if (!ballDef?.isBall) throw new Error("ballBonus.triggerSymbol must be a ball symbol");

  const { denom, betPerLine } = getBetting(cfg);

  const locked = emptyLockedGrid(cfg);

  // Seed trigger balls (keep values if present)
  for (let r = 0; r < cfg.reels; r++) {
    for (let row = 0; row < cfg.rows; row++) {
      const cell = triggerGrid?.[r]?.[row];
      if (cell?.symbolId === ballId) {
        locked[r][row] = {
          symbolId: ballId,
          ballValue: typeof cell.ballValue === "number" ? cell.ballValue : rollBallValue(rng, ballDef)
        };
      }
    }
  }

  const runningPayout = sumBallUnits(locked) * denom * betPerLine;

  return {
    locked,
    respinsLeft: cfg.bonuses.ballBonus.respins,
    newBallsThisSpin: 0,
    runningPayout,
    isComplete: false
  };
}

export function stepBallBonus(cfg: SlotConfig, rng: () => number, state: BallBonusState): BallBonusState {
  if (state.isComplete || state.respinsLeft <= 0) return state;

  const sm = symbolMap(cfg);
  const ballId = cfg.bonuses.ballBonus.triggerSymbol;
  const ballDef = sm[ballId];
  if (!ballDef?.isBall) throw new Error("ballBonus.triggerSymbol must be a ball symbol");

  const { denom, betPerLine } = getBetting(cfg);

  const locked = cloneGrid(state.locked);

  let droppedAny = false;
  let newBallsThisSpin = 0;

  for (let r = 0; r < cfg.reels; r++) {
    for (let row = 0; row < cfg.rows; row++) {
      if (locked[r][row].symbolId !== "EMPTY") continue;

      if (rng() < cfg.bonuses.ballBonus.ballDropChance) {
        locked[r][row] = { symbolId: ballId, ballValue: rollBallValue(rng, ballDef) };
        droppedAny = true;
        newBallsThisSpin++;
      }
    }
  }

  const respinsLeft = droppedAny ? cfg.bonuses.ballBonus.respins : Math.max(0, state.respinsLeft - 1);
  const isComplete = respinsLeft === 0;

  const runningPayout = sumBallUnits(locked) * denom * betPerLine;

  return {
    locked,
    respinsLeft,
    newBallsThisSpin,
    runningPayout,
    isComplete
  };
}

export function collectBallBonus(
  cfg: SlotConfig,
  rng: () => number,
  locked: Grid,
  roundWinSoFar: number,
  totalBet: number
): BallBonusCollectResult {
  const { denom, betPerLine } = getBetting(cfg);

  let units = sumBallUnits(locked);

  // Optional jackpots
  const j = cfg.bonuses.ballBonus.jackpots;
  const jc = cfg.bonuses.ballBonus.jackpotChances;
  if (j && jc) {
    if (rng() < jc.extreme) units += j.extreme;
    else if (rng() < jc.major) units += j.major;
    else if (rng() < jc.minor) units += j.minor;
  }

  const payout = units * denom * betPerLine;

  // Apply max win cap across the whole round
  const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
  const maxAllowed = maxWinMultiplier > 0 ? maxWinMultiplier * totalBet : Infinity;
  const originalTotal = roundWinSoFar + payout;

  let payoutApplied = payout;
  let finalTotalWin = originalTotal;
  let applied = false;

  if (maxWinMultiplier > 0 && originalTotal > maxAllowed) {
    applied = true;
    finalTotalWin = maxAllowed;
    payoutApplied = Math.max(0, maxAllowed - roundWinSoFar);
  }

  return {
    payout,
    payoutApplied,
    finalTotalWin,
    cap: { applied, maxAllowed, originalTotal },
    locked
  };
}

/** ---------------------------
 *  LEGACY: Full bonus in one call (kept so your current code still works)
 *  ---------------------------
 */
export function runBallBonus(cfg: SlotConfig, rng: () => number, triggerGrid?: Grid): BallBonusResult {
  const start = startBallBonus(cfg, rng, triggerGrid ?? emptyLockedGrid(cfg));

  const steps: { respinsLeft: number; locked: Grid; newBallsThisSpin: number }[] = [];
  let state = start;

  steps.push({ respinsLeft: state.respinsLeft, locked: cloneGrid(state.locked), newBallsThisSpin: 0 });

  while (!state.isComplete && state.respinsLeft > 0) {
    const next = stepBallBonus(cfg, rng, state);
    steps.push({
      respinsLeft: next.respinsLeft,
      locked: cloneGrid(next.locked),
      newBallsThisSpin: next.newBallsThisSpin
    });
    state = next;
  }

  const { totalBet } = getBetting(cfg);
  const collected = collectBallBonus(cfg, rng, state.locked, 0, totalBet);

  return { payout: collected.payout, locked: state.locked, steps };
}
