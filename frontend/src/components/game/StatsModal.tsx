import type { Stats } from "../../game/stats";
import { Modal } from "../ui/Modal";

interface Props {
  stats: Stats;
  onClose: () => void;
}

const BARS: { key: "0" | "1" | "2" | "3plus"; label: string }[] = [
  { key: "0", label: "Par ✨" },
  { key: "1", label: "+1" },
  { key: "2", label: "+2" },
  { key: "3plus", label: "+3+" },
];

export function StatsModal({ stats, onClose }: Props) {
  const winPct = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
  const maxBar = Math.max(1, ...BARS.map((b) => stats.overPar[b.key]));

  return (
    <Modal title="Your stats" onClose={onClose} maxWidth="max-w-md">
      <div className="grid grid-cols-4 gap-2 mb-6">
        {[
          { k: "Played", v: stats.played },
          { k: "Win %", v: `${winPct}%` },
          { k: "Streak", v: stats.daily.current },
          { k: "Max streak", v: stats.daily.max },
        ].map((s) => (
          <div key={s.k} className="rounded-xl bg-pitch-light/60 border border-pitch-border py-3 text-center">
            <div className="font-display text-xl font-bold text-turf">{s.v}</div>
            <div className="text-[10px] uppercase tracking-wider text-kit-dim mt-0.5 leading-tight">{s.k}</div>
          </div>
        ))}
      </div>

      <h3 className="text-xs uppercase tracking-wider text-kit-dim font-semibold mb-3">Result distribution</h3>
      <div className="space-y-2">
        {BARS.map((b) => {
          const n = stats.overPar[b.key];
          const pct = Math.round((n / maxBar) * 100);
          return (
            <div key={b.key} className="flex items-center gap-2 text-xs">
              <span className="w-12 shrink-0 text-kit-gray font-medium">{b.label}</span>
              <div className="flex-1 h-5 rounded-md bg-pitch-lighter overflow-hidden">
                <div
                  className="h-full bg-turf flex items-center justify-end px-1.5 text-[10px] font-semibold text-[#061009] min-w-[1.5rem]"
                  style={{ width: `${Math.max(pct, n > 0 ? 8 : 0)}%` }}
                >
                  {n > 0 && n}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {stats.gaveUp > 0 && (
        <p className="mt-4 text-xs text-kit-dim text-center">💀 Gave up {stats.gaveUp} time{stats.gaveUp === 1 ? "" : "s"}</p>
      )}
    </Modal>
  );
}
