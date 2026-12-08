import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireTenantSession } from "@/lib/tenant";
import { createReceiptShareToken } from "@/lib/receipt-share";
import {
  resolveTenantWavePaymentLink,
  WAVE_UNCONFIGURED_MESSAGE,
} from "@/lib/wave-tenant";
import { errorResponse, successResponse, handleApiError } from "@/lib/api-utils";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireTenantSession();
    const { id: orderId } = await params;

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        tenantId: session.tenantId,
        deletedAt: null,
      },
      include: {
        customer: true,
        tenant: {
          select: {
            name: true,
            wavePaymentLink: true,
            waveNumber: true,
          },
        },
      },
    });

    if (!order) {
      return errorResponse("Commande introuvable", 404);
    }

    const amountDue = order.totalAmount - order.paidAmount;
    if (amountDue <= 0) {
      return errorResponse("Cette commande est déjà totalement soldée.", 400);
    }

    // Isolation Multi-Tenant stricte : aucun fallback vers un compte ou lien Wave global
    const safeWaveUrl = resolveTenantWavePaymentLink(order.tenant);
    if (!safeWaveUrl) {
      return errorResponse(WAVE_UNCONFIGURED_MESSAGE, 400);
    }

    const token = await createReceiptShareToken({
      orderId: order.id,
      tenantId: order.tenantId,
    });

    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    const receiptShareUrl = `${origin}/share/receipt/${token}`;

    const whatsappMessage = `Bonjour ${order.customer.name}, voici le lien Wave de ${order.tenant.name} pour régler votre commande ${order.code} (Montant restant : ${amountDue.toLocaleString("fr-FR")} FCFA) :\n${safeWaveUrl}\n\nSuivi de votre commande : ${receiptShareUrl}`;

    return successResponse({
      orderCode: order.code,
      amountDue,
      directPaymentUrl: safeWaveUrl,
      receiptShareUrl,
      paymentLink: safeWaveUrl,
      whatsappMessage,
      provider: "WAVE_BUSINESS_LINK",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
