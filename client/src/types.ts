export type SymbolId = string;

export interface SymbolDef {
  id: SymbolId;
  label: string;
  payouts?: Record<"3" | "4" | "5", number>;
  scatterPayouts?: Record<"3" | "4" | "5", number>;
  isWild?: boolean;
  isScatter?: boolean;
  isBall?: boolean;
  ballValue?: { min: number; max: number };
}

export type SpinMode = "weights" | "strips";

export interface WildFeaturesConfig {
  expandingWildChance: number;
  wildMultiplier: number;
  wildMultiplierMode: "any" | "perWild";
  stickyWildsInFreeSpins: boolean;
}

export interface BettingConfig {
  denomOptions: number[];
  denom: number;
  betPerLineOptions: number[];
  betPerLine: number;
  enabledPaylines: number[];
}

export interface SlotConfig {
  reels: number;
  rows: number;

  symbols: SymbolDef[];

  reelWeights: Array<Record<SymbolId, number>>;
  mode?: SpinMode;
  reelStrips?: SymbolId[][];

  paylines: Array<Array<[number, number]>>;

  bonuses: {
    freeSpins: { triggerSymbol: SymbolId; count: number; spins: number; wildBoostFactor: number };
    ballBonus: {
      triggerSymbol: SymbolId; count: number; respins: number; ballDropChance: number;
      jackpots?: { minor: number; major: number; extreme: number };
      jackpotChances?: { minor: number; major: number; extreme: number };
    };
    lombardy: LombardyBonusConfig;
  };

  wildFeatures: WildFeaturesConfig;
  betting: BettingConfig;

  rtpTarget?: number;
  maxWinMultiplier?: number;
  scatterPaysOn?: "totalBet" | "betPerLine";
}

export interface Cell { symbolId: SymbolId; ballValue?: number; }
export type Grid = Cell[][];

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
  totalWin: number;
  totalBet: number;
  cap: CapInfo;

  // ✅ new: pending Hold-&-Spin bonus start state (server no longer auto-runs it)
  ballBonusStart?: BallBonusState;

  // (optional) you can keep legacy ballBonus if still defined elsewhere
  // ballBonus?: BallBonusResult;
  lombardyStart?: LombardyState;

}



export interface WinBucket { label: string; count: number; prob: number; }

export interface SimStats {
  spins: number;
  totalBetPerSpin: number;
  totalWager: number;
  totalPayout: number;
  rtp: number;
  hitRate: number;
  freeSpinsTriggers: number;
  ballBonusTriggers: number;

  // ✅ NEW (optional so old server responses still work)
  lombardyTriggers?: number;

  avgWin: number;
  stdDevWin: number;
  maxWin: number;
  percentiles: Record<string, number>;
  buckets: WinBucket[];
}


export interface BallBonusState {
  locked: Grid;
  respinsLeft: number;
  newBallsThisSpin: number;
  runningPayout: number;
  isComplete: boolean;
}

export interface BallBonusCollectResult {
  payout: number;
  payoutApplied: number;
  finalTotalWin: number;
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

