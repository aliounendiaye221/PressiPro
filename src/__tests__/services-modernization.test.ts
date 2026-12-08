import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  mockServiceFindMany,
  mockServiceFindFirst,
  mockServiceFindUnique,
  mockServiceUpdate,
  mockRequireTenantSession,
  mockRequireAdmin,
} = vi.hoisted(() => {
  process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars-pressipro";
  return {
    mockServiceFindMany: vi.fn(),
    mockServiceFindFirst: vi.fn(),
    mockServiceFindUnique: vi.fn(),
    mockServiceUpdate: vi.fn(),
    mockRequireTenantSession: vi.fn(),
    mockRequireAdmin: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    service: {
      findMany: mockServiceFindMany,
      findFirst: mockServiceFindFirst,
      findUnique: mockServiceFindUnique,
      update: mockServiceUpdate,
    },
  },
}));

vi.mock("@/lib/tenant", () => ({
  requireTenantSession: mockRequireTenantSession,
}));

vi.mock("@/lib/rbac", () => ({
  requireAdmin: mockRequireAdmin,
}));

import { servicePatchSchema } from "@/lib/validators";
import { GET as getServices } from "@/app/api/services/route";
import { PATCH as patchService } from "@/app/api/services/[id]/route";

describe("Modernisation Catalogue Services (API & Validation)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("servicePatchSchema", () => {
    it("accepte les mises à jour partielles (prix, actif, favori caisse, ordre)", () => {
      expect(servicePatchSchema.safeParse({ price: 2500 }).success).toBe(true);
      expect(servicePatchSchema.safeParse({ active: false }).success).toBe(true);
      expect(servicePatchSchema.safeParse({ isQuickItem: true, sortOrder: 3 }).success).toBe(true);
    });

    it("rejette un prix négatif ou un nom vide", () => {
      expect(servicePatchSchema.safeParse({ price: -100 }).success).toBe(false);
      expect(servicePatchSchema.safeParse({ name: "" }).success).toBe(false);
    });
  });

  describe("GET /api/services", () => {
    it("filtre uniquement active: true par défaut", async () => {
      mockRequireTenantSession.mockResolvedValue({
        userId: "u1",
        tenantId: "tenant-A",
        role: "AGENT",
      });
      mockServiceFindMany.mockResolvedValue([
        { id: "s1", name: "Boubou Bazin", price: 3000, active: true },
      ]);

      const req = new NextRequest("http://localhost/api/services");
      const res = await getServices(req);
      expect(res.status).toBe(200);
      expect(mockServiceFindMany).toHaveBeenCalledWith({
        where: { tenantId: "tenant-A", active: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
    });

    it("inclut les services inactifs sur ?includeInactive=1 pour ADMIN", async () => {
      mockRequireTenantSession.mockResolvedValue({
        userId: "u1",
        tenantId: "tenant-A",
        role: "ADMIN",
      });
      mockServiceFindMany.mockResolvedValue([]);

      const req = new NextRequest("http://localhost/api/services?includeInactive=1");
      const res = await getServices(req);
      expect(res.status).toBe(200);
      expect(mockServiceFindMany).toHaveBeenCalledWith({
        where: { tenantId: "tenant-A" },
        orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      });
    });

    it("bloque ?includeInactive=1 pour un AGENT et conserve active: true", async () => {
      mockRequireTenantSession.mockResolvedValue({
        userId: "u2",
        tenantId: "tenant-A",
        role: "AGENT",
      });
      mockServiceFindMany.mockResolvedValue([]);

      const req = new NextRequest("http://localhost/api/services?includeInactive=1");
      const res = await getServices(req);
      expect(res.status).toBe(200);
      expect(mockServiceFindMany).toHaveBeenCalledWith({
        where: { tenantId: "tenant-A", active: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      });
    });
  });

  describe("PATCH /api/services/[id]", () => {
    it("retourne 404 si le service appartient à un autre pressing (isolation multi-tenant)", async () => {
      mockRequireAdmin.mockResolvedValue({
        userId: "u1",
        tenantId: "tenant-A",
        role: "ADMIN",
      });
      mockServiceFindFirst.mockResolvedValue(null);

      const req = new NextRequest("http://localhost/api/services/srv-B", {
        method: "PATCH",
        body: JSON.stringify({ price: 2000 }),
      });

      const res = await patchService(req, { params: Promise.resolve({ id: "srv-B" }) });
      expect(res.status).toBe(404);
      expect(mockServiceFindFirst).toHaveBeenCalledWith({
        where: { id: "srv-B", tenantId: "tenant-A" },
      });
      expect(mockServiceUpdate).not.toHaveBeenCalled();
    });

    it("retourne 409 en cas de doublon de nom dans le même tenant", async () => {
      mockRequireAdmin.mockResolvedValue({
        userId: "u1",
        tenantId: "tenant-A",
        role: "ADMIN",
      });
      mockServiceFindFirst.mockResolvedValue({
        id: "srv-1",
        tenantId: "tenant-A",
        name: "Chemise",
        price: 1000,
      });
      mockServiceFindUnique.mockResolvedValue({ id: "srv-2" });

      const req = new NextRequest("http://localhost/api/services/srv-1", {
        method: "PATCH",
        body: JSON.stringify({ name: "Costume" }),
      });

      const res = await patchService(req, { params: Promise.resolve({ id: "srv-1" }) });
      expect(res.status).toBe(409);
      expect(mockServiceUpdate).not.toHaveBeenCalled();
    });

    it("met à jour partiellement prix, statut actif, favori caisse et ordre", async () => {
      mockRequireAdmin.mockResolvedValue({
        userId: "u1",
        tenantId: "tenant-A",
        role: "ADMIN",
      });
      mockServiceFindFirst.mockResolvedValue({
        id: "srv-1",
        tenantId: "tenant-A",
        name: "Boubou",
        price: 3000,
        active: true,
        isQuickItem: false,
        sortOrder: 0,
      });
      mockServiceUpdate.mockResolvedValue({
        id: "srv-1",
        tenantId: "tenant-A",
        name: "Boubou",
        price: 3500,
        active: false,
        isQuickItem: true,
        sortOrder: 2,
      });

      const req = new NextRequest("http://localhost/api/services/srv-1", {
        method: "PATCH",
        body: JSON.stringify({
          price: 3500,
          active: false,
          isQuickItem: true,
          sortOrder: 2,
        }),
      });

      const res = await patchService(req, { params: Promise.resolve({ id: "srv-1" }) });
      expect(res.status).toBe(200);
      expect(mockServiceUpdate).toHaveBeenCalledWith({
        where: { id: "srv-1" },
        data: {
          price: 3500,
          active: false,
          isQuickItem: true,
          sortOrder: 2,
        },
      });
    });
  });
});
