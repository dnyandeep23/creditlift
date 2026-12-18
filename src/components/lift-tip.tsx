import tips from "@/lib/credit-tips.json";
import type { Tip } from "@/lib/tips";
export default function LiftTip({ topic }: { topic?: Tip }) {
  if (!topic) return null;
  return (
    <aside className="lift-tip" aria-label="AI-written tip matched locally">
      <b title="Written with Gemini for fictional scenarios and matched on this device">
        AI tip
      </b>{" "}
      {tips[topic]}
    </aside>
  );
}
