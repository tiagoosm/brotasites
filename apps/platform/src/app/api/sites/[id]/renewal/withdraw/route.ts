import { ownerWithdrawRenewal } from "@/lib/server/takedown-routes";

// E55: the owner withdraws from a renewal within 7 days of paying it (direito de arrependimento).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return ownerWithdrawRenewal(request, (await params).id);
}
