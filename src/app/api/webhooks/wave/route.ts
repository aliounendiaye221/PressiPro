import { NextRequest, NextResponse } from "next/server";
import { verifyWaveWebhookSignature, WaveWebhookEvent } from "@/lib/wave";
import {
  findSubscriptionPayment,
  activateSubscriptionFromWave,
} from "@/lib/subscription-billing";

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("wave-signature");
    const webhookSecret = process.env.WAVE_WEBHOOK_SECRET;

    // Fail-closed en production : refuser tout webhook non signé si le secret n'est pas configuré
    if (!webhookSecret) {
      if (process.env.NODE_ENV === "production") {
        console.error("[Wave Webhook] WAVE_WEBHOOK_SECRET manquant en production");
        return NextResponse.json(
          { error: "Webhook secret not configured" },
          { status: 503 }
        );
      }
    } else {
      const isValid = verifyWaveWebhookSignature(signatureHeader, rawBody, webhookSecret);
      if (!isValid) {
        console.warn("[Wave Webhook] Signature invalide ou expirée");
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
      }
    }

    let event: WaveWebhookEvent;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const { type, data: session } = event;

    if (!session || !session.client_reference) {
      return NextResponse.json({ received: true, note: "No client_reference" }, { status: 200 });
    }

    const ref = session.client_reference;

    if (type === "checkout.session.completed" && session.payment_status === "succeeded") {
      // 1. Cas Abonnement SaaS PressiPro (SUB-...)
      if (ref.startsWith("SUB-")) {
        const sub = await findSubscriptionPayment(ref);
        if (sub) {
          await activateSubscriptionFromWave(sub, session, "webhook");
        } else {
          console.warn(`[Wave Webhook] SubscriptionPayment introuvable pour ref: ${ref}`);
        }
        return NextResponse.json({ received: true, type: "subscription" }, { status: 200 });
      }

      // 2. Paiements commandes pressings (PPO-*) : isolés strictement sur le compte Wave de chaque pressing
      if (ref.startsWith("PPO-")) {
        console.warn(
          `[Wave Webhook] Paiement commande ignoré sur le webhook plateforme (isolation multi-tenant) pour ref: ${ref}`
        );
        return NextResponse.json(
          { received: true, ignored: true, reason: "order_payments_isolated_per_tenant" },
          { status: 200 }
        );
      }
    }

    return NextResponse.json({ received: true, status: session.payment_status }, { status: 200 });
  } catch (error) {
    console.error("[Wave Webhook Error]", error);
    return NextResponse.json({ error: "Internal webhook error" }, { status: 500 });
  }
}
