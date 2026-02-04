export type SymbolId = string;

export interface SymbolDef {
  id: SymbolId;
  label: string;

  /** Line-pay payouts in MULTIPLES of "bet per line" */
  payouts?: Record<"3" | "4" | "5", number>;

  /** Scatter pay payouts in MULTIPLES of total bet (default) */
  scatterPayouts?: Record<"3" | "4" | "5", number>;

  isWild?: boolean;
  isScatter?: boolean;
  isBall?: boolean;
  ballValue?: { min: number; max: number };
}

export interface FreeSpinsConfig {
  triggerSymbol: SymbolId;
  count: number;
  spins: number;

  /** Boost wild probability during free spins (weights or strip-stop bias) */
  wildBoostFactor: number;
}

export interface BallBonusConfig {
  triggerSymbol: SymbolId;
  count: number;
  respins: number;

  /** chance per empty cell per respin to drop a ball */
  ballDropChance: number;

  jackpots?: { minor: number; major: number; extreme: number };
  jackpotChances?: { minor: number; major: number; extreme: number };
}

export type SpinMode = "weights" | "strips";

export interface WildFeaturesConfig {
  /** If a wild lands, it may expand to fill the reel */
  expandingWildChance: number; // 0..1

  /** Multiply a line win if wilds contribute */
  wildMultiplier: number; // e.g. 2 = 2x
  wildMultiplierMode: "any" | "perWild"; // apply once, or per wild

  /** During free spins, wild positions become sticky across spins */
  stickyWildsInFreeSpins: boolean;
}

export interface BettingConfig {
  denomOptions: number[];
  denom: number;

  betPerLineOptions: number[];
  betPerLine: number;

  /** Which paylines are active */
  enabledPaylines: number[];
}

export interface SlotConfig {
  reels: number;
  rows: number;

  symbols: SymbolDef[];

  // Mode A: weights (cell-by-cell)
  reelWeights: Array<Record<SymbolId, number>>;

  // Mode B: reel strips (real slot stops)
  mode?: SpinMode;
  reelStrips?: SymbolId[][];

  paylines: Array<Array<[number, number]>>;

  bonuses: {
    freeSpins: FreeSpinsConfig;
    ballBonus: BallBonusConfig;
    lombardy: LombardyBonusConfig
  };

  wildFeatures: WildFeaturesConfig;

  betting: BettingConfig;

  /** Optional: tune against this target */
  rtpTarget?: number;

  /** Cap the total win for a round (base + features) as multiplier × totalBet */
  maxWinMultiplier?: number;

  /** Scatter pay base: totalBet or betPerLine */
  scatterPaysOn?: "totalBet" | "betPerLine";
}

export interface Cell {
  symbolId: SymbolId;
  ballValue?: number;
}
export type Grid = Cell[][]; // grid[reel][row]

export interface LineWin {
  paylineIndex: number;
  symbolId: SymbolId;
  count: number;
  payout: number;
  wildsUsed: number;
  multiplierApplied: number;
}

export interface SpinResult {
  grid: Grid;

  lineWins: LineWin[];

  lineWinTotal: number;
  scatterWin: number;

  spinWin: number;

  scatterCount: number;
  ballCount: number;

  totalBet: number;

  triggeredFreeSpins: boolean;
  triggeredBallBonus: boolean;

  /** For sticky wilds during free spins */
  stickyWildMask?: boolean[][];
  lombardyCount: number;
  triggeredLombardyBonus: boolean;

}

export interface BallBonusStep {
  respinsLeft: number;
  locked: Grid;
  newBallsThisSpin: number;
}

export interface BallBonusResult {
  payout: number;
  locked: Grid;
  steps: BallBonusStep[];
}


export interface CapInfo {
  applied: boolean;
  maxAllowed: number;
  originalTotal: number;
}

export interface SpinEnvelope {
  base: SpinResult;
  freeSpins?: SpinResult[];
  ballBonusStart?: BallBonusState;
  totalWin: number;
  cap: CapInfo;
  totalBet: number;
  lombardyStart?: LombardyState;
}

export interface WinBucket {
  label: string;
  count: number;
  prob: number;
}

export interface SimStats {
  spins: number;
  totalBetPerSpin: number;
  totalWager: number;
  totalPayout: number;

  rtp: number;
  hitRate: number;
  freeSpinsTriggers: number;
  ballBonusTriggers: number;

  avgWin: number;
  stdDevWin: number;
  maxWin: number;

  percentiles: Record<string, number>; // payout multiples vs total bet
  buckets: WinBucket[];
}

export interface BallBonusState {
  locked: Grid;
  respinsLeft: number;
  newBallsThisSpin: number;
  runningPayout: number; // running total (no cap applied)
  isComplete: boolean;
}

export interface BallBonusCollectResult {
  payout: number;        // raw bonus payout
  payoutApplied: number; // after cap (if cap is enabled)
  finalTotalWin: number; // round win after applying cap
  cap: CapInfo;
  locked: Grid;
}

export interface LombardyBonusConfig {
  triggerSymbol: string;     // "JOKER"
  count: number;             // 3
  spins: number;             // 6
  wildBoostFactor: number;   // e.g. 3 (wilds more likely)
}

export interface LombardyState {
  spinsLeft: number;
  stickyMask?: boolean[][];
}

export interface LombardyStepResponse {
  spin: SpinResult;
  state: LombardyState;
  awardedSpins: number;      // +6 when retriggered, else 0
  creditedSpinWin: number;   // after cap
  totalWin: number;          // after cap
  cap: CapInfo;
  ballBonusStart?: BallBonusState; // if 6-ball triggers during free spins
}
