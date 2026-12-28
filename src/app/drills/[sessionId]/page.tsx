import { CodingArenaView } from "@/components/coding/CodingArenaView";

export default async function DrillSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <CodingArenaView key={sessionId} sessionId={sessionId} variant="drill" />;
}
