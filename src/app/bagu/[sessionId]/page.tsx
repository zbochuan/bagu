import { BaguArenaView } from "@/components/bagu/BaguArenaView";

export default async function BaguSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <BaguArenaView key={sessionId} sessionId={sessionId} />;
}
