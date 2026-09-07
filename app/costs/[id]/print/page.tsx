import { CostPrint } from '@/features/costs/print';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ runId?: string }>;
}) {
  return (
    <CostPrint id={(await params).id} runId={(await searchParams).runId} />
  );
}
