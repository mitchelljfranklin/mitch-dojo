import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

type GradingsPageProps = {
  params: Promise<{ disciplineId: string }>;
};

// Legacy route kept compatible — the events list now lives in the discipline
// page's Gradings tab.
export default async function GradingsPage({ params }: GradingsPageProps) {
  const { disciplineId } = await params;
  redirect(`/belts/${disciplineId}?tab=gradings`);
}
