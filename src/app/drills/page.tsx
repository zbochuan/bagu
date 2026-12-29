import { redirect } from "next/navigation";

export default function DrillsPage() {
  redirect("/library?tab=drills");
}
