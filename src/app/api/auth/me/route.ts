import {
  createToken,
  requireSession,
  tokenCookieOptions,
  IMPERSONATOR_COOKIE_NAME,
} from "@/lib/auth";
import { cookies } from "next/headers";
import { successResponse, handleApiError, errorResponse } from "@/lib/api-utils";
import { prisma } from "@/lib/db";
import {
  resolveTenantWavePaymentLink,
  resolveTenantWavePhoneNumber,
} from "@/lib/wave-tenant";

export async function GET() {
  try {
    const session = await requireSession();
    const refreshedToken = await createToken(session);
    const opts = tokenCookieOptions();

    const cookieStore = await cookies();
    const isImpersonated = Boolean(
      cookieStore.get(IMPERSONATOR_COOKIE_NAME)?.value
    );

    let tenant = null;
    try {
      tenant = await prisma.tenant.findUnique({
        where: { id: session.tenantId },
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          logoUrl: true,
          wavePaymentLink: true,
          waveNumber: true,
          omNumber: true,
          brandPrimaryColor: true,
          brandAccentColor: true,
        },
      });
    } catch {
      // Fallback query without branding/wavePaymentLink columns if DB schema is in transitional state
      tenant = await prisma.tenant.findUnique({
        where: { id: session.tenantId },
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          logoUrl: true,
          waveNumber: true,
          omNumber: true,
        },
      });
    }

    if (!tenant && session.role !== "SUPER_ADMIN") {
      return errorResponse("Tenant introuvable", 404);
    }

    const normalizedTenant = tenant
      ? {
          ...tenant,
          wavePaymentLink: resolveTenantWavePaymentLink(tenant),
          waveNumber: resolveTenantWavePhoneNumber(tenant),
        }
      : null;

    const response = successResponse({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      },
      tenant: normalizedTenant,
      isImpersonated,
    });

    response.cookies.set(opts.name, refreshedToken, opts);
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
