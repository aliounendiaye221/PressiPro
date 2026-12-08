import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyReceiptShareToken } from "@/lib/receipt-share";
import { verifyOrderTransactionBinding } from "@/lib/cinetpay";
import { errorResponse, successResponse, handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const clientIp = getClientIp(request);
    const rate = await checkRateLimit(`public:wave:status:${clientIp}`, 30, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Trop de requêtes. Veuillez patienter un instant." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const { token } = await params;
    const payload = await verifyReceiptShareToken(token);

    if (!payload) {
      return errorResponse("Lien de reçu invalide ou expiré", 401);
    }

    const { searchParams } = new URL(request.url);
    const transactionId = searchParams.get("tx")?.trim();

    if (!transactionId) {
      return errorResponse("Identifiant de transaction manquant", 400);
    }

    if (!transactionId.startsWith("PPO-")) {
      return errorResponse("Identifiant de transaction invalide pour cette commande", 400);
    }

    const order = await prisma.order.findFirst({
      where: {
        id: payload.orderId,
        tenantId: payload.tenantId,
        deletedAt: null,
        tenant: { active: true },
      },
      select: {
        id: true,
        code: true,
        tenantId: true,
        totalAmount: true,
        paidAmount: true,
        payments: {
          select: { note: true, amount: true },
        },
      },
    });

    if (!order) {
      return errorResponse("Commande introuvable", 404);
    }

    if (!verifyOrderTransactionBinding(transactionId, order, { allowLegacyUnbound: true })) {
      return errorResponse("Cette transaction ne correspond pas à ce reçu", 403);
    }

    const alreadyRecorded = order.payments.some((p: { note?: string | null }) =>
      p.note?.includes(transactionId)
    );

    if (alreadyRecorded) {
      return successResponse({
        status: "ACCEPTED",
        recorded: true,
        paidAmount: order.paidAmount,
        totalAmount: order.totalAmount,
      });
    }

    return successResponse({
      status: "PENDING",
      recorded: false,
      message: "Paiement en cours de validation",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
