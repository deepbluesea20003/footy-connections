import { Modal } from "../ui/Modal";

interface Props {
  onClose: () => void;
}

const STEPS: { emoji: string; title: string; body: string }[] = [
  {
    emoji: "🎯",
    title: "Two players, one chain",
    body: "You get a Start player and a Goal player. Build a chain of real teammates that connects them.",
  },
  {
    emoji: "👕",
    title: "Pick a club, pick a season, pick a squad-mate",
    body: "From the current player's career, choose a club they played for and which season — then pick anyone from that season's matchday squad to hop to.",
  },
  {
    emoji: "🏁",
    title: "Reach the goal in as few links as possible",
    body: "Par is the shortest chain that exists — beat it or match it for the best score. There's a new Daily puzzle every day, with streaks for playing consistently.",
  },
];

export function HowToPlayModal({ onClose }: Props) {
  return (
    <Modal title="How to play" onClose={onClose} maxWidth="max-w-sm">
      <div className="flex flex-col gap-4">
        {STEPS.map((s, i) => (
          <div key={s.title} className="flex items-start gap-3">
            <span className="text-2xl leading-none shrink-0">{s.emoji}</span>
            <div>
              <p className="text-sm font-semibold text-kit-white">
                {i + 1}. {s.title}
              </p>
              <p className="text-xs text-kit-gray leading-relaxed mt-0.5">{s.body}</p>
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={onClose}
        className="btn-primary mt-6 w-full rounded-xl py-2.5 text-sm"
      >
        Got it — let's play
      </button>
    </Modal>
  );
}
