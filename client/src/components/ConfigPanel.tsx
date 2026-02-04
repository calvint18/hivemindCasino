import React, { useEffect, useMemo, useState } from "react";
import type { SlotConfig, SpinMode } from "../types";
import { applyPreset, listPresets } from "../api.ts";

function safeJsonParse<T>(
  text: string
): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

function weightsToStrip(w: Record<string, number>): string[] {
  const strip: string[] = [];
  for (const [sym, wt] of Object.entries(w)) {
    for (let i = 0; i < Math.max(0, Math.floor(wt)); i++) strip.push(sym);
  }
  return strip.length ? strip : Object.keys(w);
}

export default function ConfigPanel({
  cfg,
  setCfg,
  setStatus,
}: {
  cfg: SlotConfig;
  setCfg: (c: SlotConfig) => void;
  setStatus: (s: string) => void;
}) {
  const [presets, setPresets] = useState<string[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string>("balanced");
  const [jsonText, setJsonText] = useState<string>("");

  useEffect(() => {
    listPresets()
      .then((p: string[]) => {
        setPresets(p);
        if (p.includes("balanced")) setSelectedPreset("balanced");
        else if (p[0]) setSelectedPreset(p[0]);
      })
      .catch((e: unknown) => setStatus(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mode = cfg.mode ?? "weights";
  const exportJson = useMemo(() => JSON.stringify(cfg, null, 2), [cfg]);

  return (
    <div
      style={{
        border: "1px solid #333",
        borderRadius: 12,
        padding: 12,
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ fontWeight: 800 }}>Config Tools</div>

      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div style={{ fontWeight: 700 }}>Mode:</div>
        <select
          value={mode}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
            const next = structuredClone(cfg);
            next.mode = e.target.value as SpinMode;
            setCfg(next);
          }}
        >
          <option value="weights">weights</option>
          <option value="strips">reel strips</option>
        </select>

        <button
          onClick={() => {
            const next = structuredClone(cfg);
            next.reelStrips = next.reelWeights.map(weightsToStrip);
            setCfg(next);
            setStatus("Generated reelStrips from weights ✅");
            setTimeout(() => setStatus(""), 800);
          }}
          style={{ padding: "8px 10px", borderRadius: 10, fontWeight: 800 }}
        >
          Generate Strips From Weights
        </button>
      </div>

      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div style={{ fontWeight: 700 }}>Presets:</div>
        <select
          value={selectedPreset}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
            setSelectedPreset(e.target.value)
          }
        >
          {presets.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button
          onClick={async () => {
            setStatus("Applying preset…");
            try {
              const newCfg = await applyPreset(selectedPreset);
              setCfg(newCfg);
              setStatus(`Preset applied: ${selectedPreset} ✅`);
              setTimeout(() => setStatus(""), 900);
            } catch (e: unknown) {
              setStatus(String(e));
            }
          }}
          style={{ padding: "8px 10px", borderRadius: 10, fontWeight: 800 }}
        >
          Apply Preset
        </button>
      </div>

      <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>
          RTP Target + Max Win Cap
        </div>

        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          RTP target (0–1):
          <input
            type="number"
            step={0.01}
            value={cfg.rtpTarget ?? 0.95}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const next = structuredClone(cfg);
              next.rtpTarget = Number(e.target.value);
              setCfg(next);
            }}
          />
        </label>

        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          Max win cap (× total bet):
          <input
            type="number"
            step={100}
            value={cfg.maxWinMultiplier ?? 0}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const next = structuredClone(cfg);
              next.maxWinMultiplier = Number(e.target.value);
              setCfg(next);
            }}
          />
        </label>
      </div>

      <div style={{ borderTop: "1px solid #222", paddingTop: 10 }}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Wild Features</div>

        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          Expanding wild chance (0–1):
          <input
            type="number"
            step={0.01}
            value={cfg.wildFeatures.expandingWildChance}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const next = structuredClone(cfg);
              next.wildFeatures.expandingWildChance = Number(e.target.value);
              setCfg(next);
            }}
          />
        </label>

        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          Wild multiplier:
          <input
            type="number"
            step={0.5}
            value={cfg.wildFeatures.wildMultiplier}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const next = structuredClone(cfg);
              next.wildFeatures.wildMultiplier = Number(e.target.value);
              setCfg(next);
            }}
          />
          <select
            value={cfg.wildFeatures.wildMultiplierMode}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const next = structuredClone(cfg);
              next.wildFeatures.wildMultiplierMode =
                e.target.value as SlotConfig["wildFeatures"]["wildMultiplierMode"];
              setCfg(next);
            }}
          >
            <option value="any">apply once</option>
            <option value="perWild">per wild</option>
          </select>
        </label>

        <label
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          Sticky wilds in Free Spins:
          <input
            type="checkbox"
            checked={cfg.wildFeatures.stickyWildsInFreeSpins}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const next = structuredClone(cfg);
              next.wildFeatures.stickyWildsInFreeSpins = e.target.checked;
              setCfg(next);
            }}
          />
        </label>
      </div>

      <div style={{ fontWeight: 700 }}>Import / Export JSON</div>
      <div style={{ display: "grid", gap: 8 }}>
        <button
          onClick={() => setJsonText(exportJson)}
          style={{
            padding: "8px 10px",
            borderRadius: 10,
            fontWeight: 800,
            width: "fit-content",
          }}
        >
          Load Current Config Into Editor
        </button>

        <textarea
          value={jsonText}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
            setJsonText(e.target.value)
          }
          rows={10}
          style={{
            width: "100%",
            borderRadius: 10,
            padding: 10,
            background: "#0b0b0b",
            color: "white",
            border: "1px solid #333",
          }}
          placeholder="Paste config JSON here to import…"
        />

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            onClick={() => {
              const parsed = safeJsonParse<SlotConfig>(jsonText);
              if (!parsed.ok) {
                setStatus(`JSON error: ${parsed.error}`);
                return;
              }
              setCfg(parsed.value);
              setStatus("Imported config ✅");
              setTimeout(() => setStatus(""), 900);
            }}
            style={{ padding: "8px 10px", borderRadius: 10, fontWeight: 800 }}
          >
            Import JSON
          </button>

          <button
            onClick={() => {
              const blob = new Blob([exportJson], {
                type: "application/json",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "slot-config.json";
              a.click();
              URL.revokeObjectURL(url);
            }}
            style={{ padding: "8px 10px", borderRadius: 10, fontWeight: 800 }}
          >
            Download JSON
          </button>
        </div>
      </div>
    </div>
  );
}
