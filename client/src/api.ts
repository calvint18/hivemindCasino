import type { SlotConfig, SpinEnvelope, SimStats } from "./types";

export async function getConfig(): Promise<SlotConfig> {
  const r = await fetch("/api/config");
  if (!r.ok) throw new Error("Failed to load config");
  return r.json();
}

export async function saveConfig(cfg: SlotConfig): Promise<void> {
  const r = await fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cfg),
  });
  if (!r.ok) throw new Error("Failed to save config");
}

export async function spin(cfg?: SlotConfig): Promise<SpinEnvelope> {
  const r = await fetch("/api/spin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ config: cfg }),
  });
  if (!r.ok) throw new Error("Spin failed");
  return r.json();
}

export async function simulate(spins: number, cfg?: SlotConfig): Promise<SimStats> {
  const r = await fetch("/api/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spins, config: cfg }),
  });
  if (!r.ok) throw new Error("Sim failed");
  return r.json();
}

/** --- Presets --- */
export async function listPresets(): Promise<string[]> {
  const r = await fetch("/api/presets");
  if (!r.ok) throw new Error("Failed to load presets");
  const data = (await r.json()) as { names: string[] };
  return data.names;
}

export async function applyPreset(name: string): Promise<SlotConfig> {
  const r = await fetch(`/api/presets/${name}`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to apply preset");
  return r.json();
}
