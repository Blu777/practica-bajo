"use client";

import { useEffect, useState } from "react";
import { Gauge, Minus, Plus } from "lucide-react";
import { PracticeTools } from "./PracticeTools";

interface PracticePanelProps {
  itemId: number;
  bpmCurrent: number | null;
  bpmTarget: number | null;
  onBpmSaved: (bpmCurrent: number | null, bpmTarget: number | null) => void;
}

export function PracticePanel({
  itemId,
  bpmCurrent,
  bpmTarget,
  onBpmSaved,
}: PracticePanelProps) {
  const [currentInput, setCurrentInput] = useState(bpmCurrent ? String(bpmCurrent) : "");
  const [targetInput, setTargetInput] = useState(bpmTarget ? String(bpmTarget) : "");
  const [savingBpm, setSavingBpm] = useState(false);

  useEffect(() => {
    setCurrentInput(bpmCurrent ? String(bpmCurrent) : "");
  }, [bpmCurrent]);

  useEffect(() => {
    setTargetInput(bpmTarget ? String(bpmTarget) : "");
  }, [bpmTarget]);

  const saveBpm = async (nextCur: number | null, nextTar: number | null) => {
    setSavingBpm(true);
    try {
      const res = await fetch(`/api/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bpm_current: nextCur,
          bpm_target: nextTar,
        }),
      });
      if (res.ok) {
        onBpmSaved(nextCur, nextTar);
      }
    } finally {
      setSavingBpm(false);
    }
  };

  const parsedCurrent = currentInput ? Number(currentInput) : null;
  const parsedTarget = targetInput ? Number(targetInput) : null;
  const progress =
    parsedCurrent && parsedTarget && parsedTarget > 0
      ? Math.min(100, Math.round((parsedCurrent / parsedTarget) * 100))
      : null;

  const stepCurrentBpm = (delta: number) => {
    const base = parsedCurrent ?? 60;
    const next = Math.max(20, Math.min(300, base + delta));
    setCurrentInput(String(next));
    void saveBpm(next, parsedTarget);
  };

  return (
    <div className="space-y-4">
      {/* BPM Progress Card */}
      <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Gauge className="h-4 w-4 text-amber-400" />
            Seguimiento de BPM
          </h3>
          {savingBpm && <span className="text-[11px] text-slate-500">Guardando...</span>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">BPM actual</label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepCurrentBpm(-5)}
                title="-5 BPM"
                className="rounded-lg border border-[#262e42] bg-[#0d1018] p-2 text-slate-300 hover:border-amber-500/40 hover:text-amber-300"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={20}
                max={300}
                value={currentInput}
                onChange={(e) => setCurrentInput(e.target.value)}
                onBlur={() => void saveBpm(parsedCurrent, parsedTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void saveBpm(parsedCurrent, parsedTarget);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                placeholder="80"
                className="w-full rounded-lg border border-[#262e42] bg-[#0d1018] px-2.5 py-1.5 text-center font-mono text-sm text-amber-300 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => stepCurrentBpm(5)}
                title="+5 BPM"
                className="rounded-lg border border-[#262e42] bg-[#0d1018] p-2 text-slate-300 hover:border-amber-500/40 hover:text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-slate-400">BPM objetivo</label>
            <input
              type="number"
              min={20}
              max={300}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              onBlur={() => void saveBpm(parsedCurrent, parsedTarget)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void saveBpm(parsedCurrent, parsedTarget);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="120"
              className="w-full rounded-lg border border-[#262e42] bg-[#0d1018] px-3 py-1.5 text-center font-mono text-sm text-slate-200 outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {progress !== null && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {parsedCurrent} / {parsedTarget} BPM
              </span>
              <span className="font-mono font-semibold text-emerald-400">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1e2638]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Unified Practice Tools (Metrónomo | Batería | Afinador) */}
      <PracticeTools exerciseBpm={parsedCurrent} />
    </div>
  );
}
