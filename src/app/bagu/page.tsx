import { redirect } from "next/navigation";

export default function BaguPage() {
  redirect("/library?tab=theory");
}
