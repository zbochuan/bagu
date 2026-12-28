import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export default function BaguPage() {
  return (
    <ArenaCardPicker
      title="Bagu Grilling Arena"
      subtitle="Pure-text multi-turn Socratic theory interrogation (2–4 probes) under Gentle, Standard, or Pressure strictness, ending in a Checklist Diff."
      cardTypes={["bagu"]}
      showAssistPicker={false}
      showStrictnessPicker
    />
  );
}
