import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export default function CodingPage() {
  return (
    <ArenaCardPicker
      title="Coding Arena"
      subtitle="Practice the LeetCode Hot 100 by topic, or switch to AI implementations. Run Python tests locally."
      cardTypes={["ai_coding", "leetcode"]}
      defaultAssistLevel="L2"
      useSavedAssistDefault
      showAssistPicker
    />
  );
}
