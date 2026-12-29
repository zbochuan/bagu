import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export default function DrillsPage() {
  return (
    <ArenaCardPicker
      title="3-Minute Syntax Drills"
      subtitle="Rapid muscle-memory drills for Python stdlib, NumPy, and PyTorch idioms. Fast runner loop, no mandatory follow-up."
      cardTypes={["syntax_drill"]}
      defaultAssistLevel="L2"
      useSavedAssistDefault
      showAssistPicker
    />
  );
}
