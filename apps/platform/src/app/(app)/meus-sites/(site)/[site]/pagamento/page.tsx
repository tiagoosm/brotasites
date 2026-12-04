import { paymentProvider } from "@/lib/server/payments";
import { PaymentScreen } from "./payment-screen";

// The server decides how this screen can pay (E53): Stripe's Checkout, the test payment (never in
// production, by paymentProvider), or nothing while payments are off. The browser never chooses.
export const dynamic = "force-dynamic";

export default function PaymentPage() {
  return <PaymentScreen mode={paymentProvider()?.id ?? null} />;
}
