import { SlotConfig, SimStats, WinBucket } from "./types";
import { runBallBonus, spinOnce } from "./engine";

function stddev(values: number[]): number {
  const n = values.length;
  if (n <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const varSum = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  return Math.sqrt(varSum);
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const w = idx - lo;
  return sorted[lo] * (1 - w) + sorted[hi] * w;
}

export function simulate(cfg: SlotConfig, rng: () => number, spins: number): SimStats {
  let totalPayout = 0;
  let wins = 0;
  let freeSpinsTriggers = 0;
  let ballBonusTriggers = 0;

  const payouts: number[] = []; // absolute payouts per base spin "round"
  const multiples: number[] = []; // payout / totalBet
  let maxWin = 0;

  // total bet is constant per sim (since cfg fixed)
  const baseSpin = spinOnce(cfg, rng);
  const totalBetPerSpin = baseSpin.totalBet;

  for (let i = 0; i < spins; i++) {
    const res = spinOnce(cfg, rng);
    let payout = res.spinWin;

    if (res.triggeredFreeSpins) {
      freeSpinsTriggers++;
      let sticky: boolean[][] | undefined = undefined;

      for (let fs = 0; fs < cfg.bonuses.freeSpins.spins; fs++) {
        const fr = spinOnce(cfg, rng, { freeSpin: true, stickyMask: sticky });
        sticky = fr.stickyWildMask;
        payout += fr.spinWin;

        if (fr.triggeredBallBonus) {
          ballBonusTriggers++;
          payout += runBallBonus(cfg, rng, fr.grid).payout;

        }
      }
    }

    if (res.triggeredBallBonus) {
      ballBonusTriggers++;
      payout += runBallBonus(cfg, rng, res.grid).payout;

    }

    // cap (same as runtime cap)
    const maxWinMultiplier = cfg.maxWinMultiplier ?? 0;
    if (maxWinMultiplier > 0) {
      const maxAllowed = maxWinMultiplier * totalBetPerSpin;
      if (payout > maxAllowed) payout = maxAllowed;
    }

    totalPayout += payout;
    if (payout > 0) wins++;
    if (payout > maxWin) maxWin = payout;

    payouts.push(payout);
    multiples.push(payout / totalBetPerSpin);
  }

  const totalWager = spins * totalBetPerSpin;

  // buckets in terms of multiples
  const labels = ["0", "0-1x", "1-2x", "2-5x", "5-10x", "10-25x", "25-50x", "50-100x", "100x+"];
  const counts = new Array(labels.length).fill(0);

  for (const m of multiples) {
    if (m === 0) counts[0]++;
    else if (m <= 1) counts[1]++;
    else if (m <= 2) counts[2]++;
    else if (m <= 5) counts[3]++;
    else if (m <= 10) counts[4]++;
    else if (m <= 25) counts[5]++;
    else if (m <= 50) counts[6]++;
    else if (m <= 100) counts[7]++;
    else counts[8]++;
  }

  const buckets: WinBucket[] = labels.map((label, i) => ({
    label,
    count: counts[i],
    prob: counts[i] / spins
  }));

  const sorted = [...multiples].sort((a, b) => a - b);
  const percentiles = {
    p50: percentile(sorted, 0.50),
    p90: percentile(sorted, 0.90),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    p999: percentile(sorted, 0.999)
  };

  return {
    spins,
    totalBetPerSpin,
    totalWager,
    totalPayout,
    rtp: totalPayout / totalWager,
    hitRate: wins / spins,
    freeSpinsTriggers,
    ballBonusTriggers,
    avgWin: totalPayout / spins,
    stdDevWin: stddev(payouts),
    maxWin,
    percentiles,
    buckets
  };
}
