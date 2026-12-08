import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  mockOrderFindFirst,
  mockTenantFindUnique,
  mockTenantUpdate,
  mockRequireAdmin,
  mockRequireTenantSession,
  mockAuditLog,
  mockFetch,
} = vi.hoisted(() => {
  process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars-pressipro";
  return {
    mockOrderFindFirst: vi.fn(),
    mockTenantFindUnique: vi.fn(),
    mockTenantUpdate: vi.fn(),
    mockRequireAdmin: vi.fn(),
    mockRequireTenantSession: vi.fn(),
    mockAuditLog: vi.fn(),
    mockFetch: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    order: {
      findFirst: mockOrderFindFirst,
    },
    tenant: {
      findUnique: mockTenantFindUnique,
      update: mockTenantUpdate,
    },
  },
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, retryAfterSeconds: 0 }),
}));

vi.mock("@/lib/rbac", () => ({
  requireAdmin: mockRequireAdmin,
}));

vi.mock("@/lib/tenant", () => ({
  requireTenantSession: mockRequireTenantSession,
}));

vi.mock("@/lib/audit", () => ({
  auditLog: mockAuditLog,
}));

global.fetch = mockFetch as unknown as typeof fetch;

import {
  isValidWavePhoneNumber,
  normalizeWavePaymentLink,
  resolveTenantWavePaymentLink,
  resolveTenantWavePhoneNumber,
  WAVE_UNCONFIGURED_MESSAGE,
} from "@/lib/wave-tenant";
import { createReceiptShareToken } from "@/lib/receipt-share";
import { POST as publicWavePost } from "@/app/api/public/receipt/[token]/wave/route";
import { POST as orderWaveInitiatePost } from "@/app/api/orders/[id]/wave/initiate/route";
import { PUT as tenantPut } from "@/app/api/tenant/route";

describe("Isolation Multi-Tenant des paiements Wave par pressing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WAVE_API_KEY = "wave_sn_prod_platform_key_do_not_use_for_tenants";
    process.env.PLATFORM_WAVE_URL = "https://pay.wave.com/m/M_sn_PLATFORM_ONLY/c/sn/";
    process.env.NEXT_PUBLIC_APP_URL = "https://pressipro.tech";
  });

  describe("Validation stricte des liens marchands Wave", () => {
    it("accepte uniquement les URLs HTTPS pay.wave.com/m/...", () => {
      expect(normalizeWavePaymentLink("https://pay.wave.com/m/M_sn_PressingA/c/sn/")).toBe(
        "https://pay.wave.com/m/M_sn_PressingA/c/sn/"
      );
      expect(normalizeWavePaymentLink("  pay.wave.com/m/M_sn_PressingB  ")).toBe(
        "https://pay.wave.com/m/M_sn_PressingB"
      );
    });

    it("rejette les domaines tiers, HTTP, phishing et chemins hors /m/...", () => {
      expect(normalizeWavePaymentLink("http://pay.wave.com/m/M_sn_PressingA")).toBeNull();
      expect(normalizeWavePaymentLink("https://evil.com/m/M_sn_PressingA")).toBeNull();
      expect(normalizeWavePaymentLink("https://pay.wave.com.evil.com/m/M_sn_PressingA")).toBeNull();
      expect(normalizeWavePaymentLink("https://user:pass@pay.wave.com/m/M_sn_PressingA")).toBeNull();
      expect(normalizeWavePaymentLink("https://pay.wave.com/checkout/123")).toBeNull();
      expect(normalizeWavePaymentLink("77 123 45 67")).toBeNull();
      expect(normalizeWavePaymentLink("")).toBeNull();
      expect(normalizeWavePaymentLink(null)).toBeNull();
    });

    it("valide les numéros de téléphone Wave sans autoriser d'URL", () => {
      expect(isValidWavePhoneNumber("78 123 45 67")).toBe(true);
      expect(isValidWavePhoneNumber("+221 77 000 00 00")).toBe(true);
      expect(isValidWavePhoneNumber("")).toBe(true);
      expect(isValidWavePhoneNumber("https://pay.wave.com/m/M_sn_test")).toBe(false);
      expect(isValidWavePhoneNumber("12345")).toBe(false);
    });

    it("isole la résolution du lien par pressing sans jamais basculer sur un lien global ou téléphone", () => {
      const pressingA = {
        wavePaymentLink: "https://pay.wave.com/m/M_sn_Alpha/c/sn/",
        waveNumber: "77 111 11 11",
      };
      const pressingB = {
        wavePaymentLink: null,
        waveNumber: "77 222 22 22",
      };
      const legacyPressingC = {
        wavePaymentLink: null,
        waveNumber: "https://pay.wave.com/m/M_sn_LegacyC/c/sn/",
      };

      expect(resolveTenantWavePaymentLink(pressingA)).toBe("https://pay.wave.com/m/M_sn_Alpha/c/sn/");
      expect(resolveTenantWavePhoneNumber(pressingA)).toBe("77 111 11 11");

      expect(resolveTenantWavePaymentLink(pressingB)).toBeNull();
      expect(resolveTenantWavePhoneNumber(pressingB)).toBe("77 222 22 22");

      expect(resolveTenantWavePaymentLink(legacyPressingC)).toBe(
        "https://pay.wave.com/m/M_sn_LegacyC/c/sn/"
      );
      expect(resolveTenantWavePhoneNumber(legacyPressingC)).toBeNull();
    });
  });

  describe("POST /api/public/receipt/[token]/wave", () => {
    it("retourne exclusivement le lien Wave du Pressing A sans appeler l'API Wave globale", async () => {
      const token = await createReceiptShareToken({
        orderId: "ord-a-1",
        tenantId: "tenant-a",
      });

      mockOrderFindFirst.mockResolvedValueOnce({
        id: "ord-a-1",
        code: "P-00010",
        tenantId: "tenant-a",
        totalAmount: 10000,
        paidAmount: 2000,
        tenant: {
          name: "Pressing Alpha",
          wavePaymentLink: "https://pay.wave.com/m/M_sn_Alpha/c/sn/",
          waveNumber: "771111111",
        },
      });

      const req = new NextRequest(`https://pressipro.tech/api/public/receipt/${token}/wave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 8000 }),
      });

      const res = await publicWavePost(req, { params: Promise.resolve({ token }) });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.paymentUrl).toBe("https://pay.wave.com/m/M_sn_Alpha/c/sn/");
      expect(data.provider).toBe("WAVE_BUSINESS_LINK");
      expect(mockFetch).not.toHaveBeenCalled();
      expect(mockOrderFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "ord-a-1",
            tenantId: "tenant-a",
          }),
        })
      );
    });

    it("bloque tout paiement Wave si le Pressing B n'a pas configuré son lien, même avec WAVE_API_KEY/PLATFORM_WAVE_URL actifs", async () => {
      const token = await createReceiptShareToken({
        orderId: "ord-b-1",
        tenantId: "tenant-b",
      });

      mockOrderFindFirst.mockResolvedValueOnce({
        id: "ord-b-1",
        code: "P-00010",
        tenantId: "tenant-b",
        totalAmount: 10000,
        paidAmount: 0,
        tenant: {
          name: "Pressing Beta",
          wavePaymentLink: null,
          waveNumber: "772222222",
        },
      });

      const req = new NextRequest(`https://pressipro.tech/api/public/receipt/${token}/wave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: 10000 }),
      });

      const res = await publicWavePost(req, { params: Promise.resolve({ token }) });
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe(WAVE_UNCONFIGURED_MESSAGE);
      expect(data.paymentUrl).toBeUndefined();
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/orders/[id]/wave/initiate", () => {
    it("retourne le lien Wave et le message WhatsApp propres au pressing de la commande", async () => {
      mockRequireTenantSession.mockResolvedValueOnce({
        userId: "u-a",
        tenantId: "tenant-a",
        role: "ADMIN",
      });
      mockOrderFindFirst.mockResolvedValueOnce({
        id: "ord-a-1",
        code: "P-00042",
        tenantId: "tenant-a",
        totalAmount: 5000,
        paidAmount: 1000,
        customer: { name: "Aminata Diop", phone: "771234567" },
        tenant: {
          name: "Pressing Alpha",
          wavePaymentLink: "https://pay.wave.com/m/M_sn_Alpha/c/sn/",
          waveNumber: null,
        },
      });

      const req = new NextRequest("https://pressipro.tech/api/orders/ord-a-1/wave/initiate", {
        method: "POST",
      });
      const res = await orderWaveInitiatePost(req, { params: Promise.resolve({ id: "ord-a-1" }) });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.paymentLink).toBe("https://pay.wave.com/m/M_sn_Alpha/c/sn/");
      expect(data.directPaymentUrl).toBe("https://pay.wave.com/m/M_sn_Alpha/c/sn/");
      expect(data.whatsappMessage).toContain("https://pay.wave.com/m/M_sn_Alpha/c/sn/");
      expect(data.whatsappMessage).not.toContain("M_sn_PLATFORM_ONLY");
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("refuse d'initier un lien Wave si le pressing n'a pas configuré son propre lien", async () => {
      mockRequireTenantSession.mockResolvedValueOnce({
        userId: "u-b",
        tenantId: "tenant-b",
        role: "ADMIN",
      });
      mockOrderFindFirst.mockResolvedValueOnce({
        id: "ord-b-1",
        code: "P-00099",
        tenantId: "tenant-b",
        totalAmount: 7500,
        paidAmount: 0,
        customer: { name: "Moussa Ndiaye", phone: "779876543" },
        tenant: {
          name: "Pressing Beta",
          wavePaymentLink: null,
          waveNumber: "772222222",
        },
      });

      const req = new NextRequest("https://pressipro.tech/api/orders/ord-b-1/wave/initiate", {
        method: "POST",
      });
      const res = await orderWaveInitiatePost(req, { params: Promise.resolve({ id: "ord-b-1" }) });
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe(WAVE_UNCONFIGURED_MESSAGE);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("empêche un pressing A d'initier un lien Wave pour une commande du pressing B", async () => {
      mockRequireTenantSession.mockResolvedValueOnce({
        userId: "u-a",
        tenantId: "tenant-a",
        role: "ADMIN",
      });
      mockOrderFindFirst.mockResolvedValueOnce(null);

      const req = new NextRequest("https://pressipro.tech/api/orders/ord-b-1/wave/initiate", {
        method: "POST",
      });
      const res = await orderWaveInitiatePost(req, { params: Promise.resolve({ id: "ord-b-1" }) });

      expect(res.status).toBe(404);
      expect(mockOrderFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "ord-b-1",
            tenantId: "tenant-a",
          }),
        })
      );
    });
  });

  describe("PUT /api/tenant — Isolation de mise à jour des paramètres Wave", () => {
    it("met à jour uniquement le tenant de la session même si un autre tenantId est injecté dans le payload", async () => {
      mockRequireAdmin.mockResolvedValueOnce({
        userId: "admin-a",
        tenantId: "tenant-a",
        role: "ADMIN",
      });
      mockTenantUpdate.mockResolvedValueOnce({
        id: "tenant-a",
        name: "Pressing Alpha",
        address: null,
        phone: null,
        wavePaymentLink: "https://pay.wave.com/m/M_sn_AlphaNew/c/sn/",
        waveNumber: "781234567",
        omNumber: null,
        logoUrl: null,
        brandPrimaryColor: null,
        brandAccentColor: null,
        cinetpaySiteId: null,
        cinetpayApiKey: null,
        cinetpaySecretKey: null,
        cinetpayEnabled: false,
      });

      const req = new NextRequest("https://pressipro.tech/api/tenant", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "tenant-b",
          tenantId: "tenant-b",
          wavePaymentLink: "https://pay.wave.com/m/M_sn_AlphaNew/c/sn/",
          waveNumber: "781234567",
        }),
      });

      const res = await tenantPut(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.wavePaymentLink).toBe("https://pay.wave.com/m/M_sn_AlphaNew/c/sn/");
      expect(mockTenantUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "tenant-a" },
          data: expect.objectContaining({
            wavePaymentLink: "https://pay.wave.com/m/M_sn_AlphaNew/c/sn/",
            waveNumber: "781234567",
          }),
        })
      );
    });

    it("rejette une URL non-Wave lors de la sauvegarde des paramètres", async () => {
      mockRequireAdmin.mockResolvedValueOnce({
        userId: "admin-a",
        tenantId: "tenant-a",
        role: "ADMIN",
      });

      const req = new NextRequest("https://pressipro.tech/api/tenant", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wavePaymentLink: "https://evil-phishing.example.com/pay",
        }),
      });

      const res = await tenantPut(req);
      expect(res.status).toBe(400);
      expect(mockTenantUpdate).not.toHaveBeenCalled();
    });
  });
});
