import { SlotConfig } from "./types";

const baseWeights = { PATS: 8, PHI: 8, DIGGS: 10, DARNOLD: 10, JSN: 10, MAYE: 3, BONUS: 2, BALL: 2 , JOKER: 2};

function weightsToStrip(w: Record<string, number>): string[] {
  const strip: string[] = [];
  for (const [sym, wt] of Object.entries(w)) {
    for (let i = 0; i < Math.max(0, Math.floor(wt)); i++) strip.push(sym);
  }
  return strip.length ? strip : Object.keys(w);
}

export const defaultConfig: SlotConfig = {
  reels: 5,
  rows: 3,

  mode: "weights",

  symbols: [
    { id: "PATS", label: "Pats", payouts: { "3": 6, "4": 20, "5": 80 } },
    { id: "PHI", label: "Philly", payouts: { "3": 5, "4": 16, "5": 60 } },
    { id: "DIGGS", label: "Diggs", payouts: { "3": 4, "4": 12, "5": 40 } },
    { id: "DARNOLD", label: "Darnold", payouts: { "3": 3, "4": 10, "5": 30 } },
    { id: "JSN", label: "JSN", payouts: { "3": 3, "4": 9, "5": 28 } },

    { id: "MAYE", label: "Drake Maye (Wild)", isWild: true, payouts: { "3": 8, "4": 30, "5": 120 } },

    // BONUS is a scatter AND pays as a scatter:
    { id: "BONUS", label: "Bonus (Scatter)", isScatter: true, scatterPayouts: { "3": 2, "4": 10, "5": 50 } },

    { id: "BALL", label: "Money Ball", isBall: true, ballValue: { min: 1, max: 50 } },

    {id: "JOKER", label: "Joker"}
    
  ],

  reelWeights: Array.from({ length: 5 }, () => ({ ...baseWeights })),
  reelStrips: Array.from({ length: 5 }, () => weightsToStrip(baseWeights)),

  paylines: [
    [[0,1],[1,1],[2,1],[3,1],[4,1]],
    [[0,0],[1,0],[2,0],[3,0],[4,0]],
    [[0,2],[1,2],[2,2],[3,2],[4,2]],
    [[0,0],[1,1],[2,2],[3,1],[4,0]],
    [[0,2],[1,1],[2,0],[3,1],[4,2]]
  ],

  bonuses: {
    freeSpins: { triggerSymbol: "BONUS", count: 3, spins: 10, wildBoostFactor: 2.0 },
    ballBonus: {
      triggerSymbol: "BALL",
      count: 6,
      respins: 3,
      ballDropChance: 0.08,
      jackpots: { minor: 100, major: 500, extreme: 5000 },
      jackpotChances: { minor: 0.02, major: 0.004, extreme: 0.0005 }
    },
    lombardy: {
      triggerSymbol: "JOKER",
      count: 3,
      spins: 6,
      wildBoostFactor: 2
    }

  },

  wildFeatures: {
    expandingWildChance: 0.08,
    wildMultiplier: 2,
    wildMultiplierMode: "any",
    stickyWildsInFreeSpins: true
  },

  betting: {
    denomOptions: [0.1, 0.25, 0.5, 1, 2],
    denom: 1,
    betPerLineOptions: [1, 2, 5, 10],
    betPerLine: 1,
    enabledPaylines: [0, 1, 2, 3, 4]
  },

  scatterPaysOn: "totalBet",
  rtpTarget: 0.95,
  maxWinMultiplier: 5000
};

