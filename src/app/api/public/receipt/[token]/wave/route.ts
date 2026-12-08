import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyReceiptShareToken } from "@/lib/receipt-share";
import {
  resolveTenantWavePaymentLink,
  WAVE_UNCONFIGURED_MESSAGE,
} from "@/lib/wave-tenant";
import { errorResponse, successResponse, handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const clientIp = getClientIp(request);
    const rateLimit = await checkRateLimit(`public:wave:init:${clientIp}`, 10, 60 * 1000);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Trop de tentatives de paiement. Veuillez patienter 1 minute." },
        { status: 429 }
      );
    }

    const { token } = await params;
    const payload = await verifyReceiptShareToken(token);

    if (!payload) {
      return errorResponse("Lien de reçu invalide ou expiré", 401);
    }

    const order = await prisma.order.findFirst({
      where: {
        id: payload.orderId,
        tenantId: payload.tenantId,
        deletedAt: null,
        tenant: { active: true },
      },
      include: {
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
      return errorResponse("Cette commande est déjà intégralement payée.", 400);
    }

    let bodyAmount: number | undefined;
    try {
      const body = await request.json();
      if (body?.amount && typeof body.amount === "number") {
        bodyAmount = body.amount;
      }
    } catch {
      // ignore
    }

    const paymentAmount =
      bodyAmount && bodyAmount > 0 && bodyAmount <= amountDue
        ? Math.round(bodyAmount)
        : amountDue;

    // Isolation Multi-Tenant stricte : utiliser uniquement le lien marchand Wave du pressing.
    // Aucun fallback vers WAVE_API_KEY, PLATFORM_WAVE_URL, waveNumber ou phone.
    const safeWaveUrl = resolveTenantWavePaymentLink(order.tenant);
    if (!safeWaveUrl) {
      return errorResponse(WAVE_UNCONFIGURED_MESSAGE, 400);
    }

    return successResponse({
      paymentUrl: safeWaveUrl,
      tenantName: order.tenant.name,
      orderCode: order.code,
      amount: paymentAmount,
      provider: "WAVE_BUSINESS_LINK",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
