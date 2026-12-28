import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export default function CodingPage() {
  return (
    <ArenaCardPicker
      title="Coding Arena"
      subtitle="AI core implementations and classic algorithms with CodeMirror 6 + Vim, hot-swappable L1/L2/L3 training wheels, local Python runner, and Socratic Examiner."
      cardTypes={["ai_coding", "leetcode"]}
      defaultAssistLevel="L2"
      showAssistPicker
    />
  );
}
