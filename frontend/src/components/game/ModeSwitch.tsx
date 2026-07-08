export type GameMode = "daily" | "free";

interface Props {
  mode: GameMode;
  dailyNumber: number | null;
  onChange: (mode: GameMode) => void;
}

/** Prominent daily/free-play segmented control — the front door of the game. */
export function ModeSwitch({ mode, dailyNumber, onChange }: Props) {
  return (
    <div className="mx-auto max-w-xs sm:max-w-sm glass rounded-2xl p-1.5 flex gap-1">
      <button
        onClick={() => onChange("daily")}
        aria-current={mode === "daily" ? "page" : undefined}
        className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
          mode === "daily"
            ? "bg-turf text-[#061009] shadow-[0_8px_24px_-10px_rgba(21,224,129,0.5)]"
            : "text-kit-gray hover:text-kit-white hover:bg-pitch-lighter/60"
        }`}
      >
        <span aria-hidden="true">📅</span>
        <span>{dailyNumber != null ? `Daily #${dailyNumber}` : "Daily"}</span>
      </button>
      <button
        onClick={() => onChange("free")}
        aria-current={mode === "free" ? "page" : undefined}
        className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
          mode === "free"
            ? "bg-electric text-white shadow-[0_8px_24px_-10px_rgba(21,101,255,0.5)]"
            : "text-kit-gray hover:text-kit-white hover:bg-pitch-lighter/60"
        }`}
      >
        <span aria-hidden="true">🎲</span>
        <span>Free play</span>
      </button>
    </div>
  );
}
