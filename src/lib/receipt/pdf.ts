import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { prisma } from "@/lib/db";
import { formatDate, getPaymentStatus, type ReceiptData } from "./mapper";
import { ReceiptPDF } from "./template";
import { generateQRDataURL } from "./qr";
import { createReceiptShareToken } from "@/lib/receipt-share";
import {
  resolveTenantWavePaymentLink,
  resolveTenantWavePhoneNumber,
} from "@/lib/wave-tenant";

const RECEIPT_CACHE_TTL_MS = 10 * 60 * 1000;
const RECEIPT_CACHE_MAX_ENTRIES = 40;

function sanitizePdfLogoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("data:image/")) {
    return trimmed.length <= 500_000 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|0\.)/.test(host) ||
      host === "[::1]"
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

type OrderReceiptArgs = {
  tenantId: string;
  orderId: string;
  isDuplicate?: boolean;
};

export type OrderReceiptDataResult = {
  orderId: string;
  orderCode: string;
  receiptData: ReceiptData;
};

export type OrderReceiptPdfResult = {
  orderId: string;
  orderCode: string;
  pdfBuffer: Uint8Array;
  fromCache: boolean;
};

type ReceiptPdfCacheEntry = {
  fingerprint: string;
  buffer: Uint8Array;
  expiresAt: number;
};

const receiptPdfCache = new Map<string, ReceiptPdfCacheEntry>();

function cacheKey(tenantId: string, orderId: string, isDuplicate: boolean): string {
  return `${tenantId}:${orderId}:${isDuplicate ? "duplicate" : "standard"}`;
}

function purgeExpiredCacheEntries(now: number) {
  for (const [key, entry] of receiptPdfCache.entries()) {
    if (entry.expiresAt <= now) {
      receiptPdfCache.delete(key);
    }
  }
}

function enforceCacheLimit() {
  if (receiptPdfCache.size <= RECEIPT_CACHE_MAX_ENTRIES) {
    return;
  }

  const sortedEntries = Array.from(receiptPdfCache.entries()).sort(
    (a, b) => a[1].expiresAt - b[1].expiresAt
  );
  const overflowCount = sortedEntries.length - RECEIPT_CACHE_MAX_ENTRIES;

  for (let index = 0; index < overflowCount; index += 1) {
    receiptPdfCache.delete(sortedEntries[index][0]);
  }
}

async function fetchOrderForReceipt(tenantId: string, orderId: string) {
  return prisma.order.findFirst({
    where: { id: orderId, tenantId, deletedAt: null },
    include: {
      customer: true,
      items: true,
      tenant: {
        select: {
          name: true,
          address: true,
          phone: true,
          logoUrl: true,
          brandPrimaryColor: true,
          brandAccentColor: true,
          wavePaymentLink: true,
          waveNumber: true,
          omNumber: true,
        },
      },
    },
  });
}

type OrderForReceipt = NonNullable<Awaited<ReturnType<typeof fetchOrderForReceipt>>>;

function buildFingerprint(order: OrderForReceipt, isDuplicate: boolean): string {
  return [
    order.updatedAt.getTime(),
    order.status,
    order.totalAmount,
    order.paidAmount,
    order.items.length,
    order.tenant.wavePaymentLink || "",
    order.tenant.waveNumber || "",
    isDuplicate ? "duplicate" : "standard",
  ].join(":");
}

async function buildReceiptData(order: OrderForReceipt, isDuplicate: boolean): Promise<ReceiptData> {
  const amountDue = Math.max(0, order.totalAmount - order.paidAmount);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://pressipro.vercel.app").replace(/\/+$/, "");
  let qrText = `${appUrl}/orders/${order.id}`;

  try {
    const shareToken = await createReceiptShareToken({
      orderId: order.id,
      tenantId: order.tenantId,
      duplicate: isDuplicate,
    });
    qrText = `${appUrl}/share/receipt/${shareToken}`;
  } catch (err) {
    console.warn("[Receipt] Failed to create share token for QR, fallback to order path", err);
  }

  const qrDataUrl = await generateQRDataURL(qrText);

  return {
    tenantName: order.tenant.name,
    tenantLogoUrl: sanitizePdfLogoUrl(order.tenant.logoUrl),
    tenantPrimaryColor: order.tenant.brandPrimaryColor,
    tenantAccentColor: order.tenant.brandAccentColor,
    tenantAddress: order.tenant.address,
    tenantPhone: order.tenant.phone,
    tenantWavePaymentLink: resolveTenantWavePaymentLink(order.tenant),
    tenantWaveNumber: resolveTenantWavePhoneNumber(order.tenant),
    tenantOmNumber: order.tenant.omNumber,
    orderCode: order.code,
    orderDate: formatDate(order.createdAt.toISOString()),
    promisedDate: order.promisedAt ? formatDate(order.promisedAt.toISOString()) : null,
    customerName: order.customer.name,
    customerPhone: order.customer.phone,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: order.items.map((item: any) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.total,
      weight: item.weight,
      pricingType: item.pricingType,
    })),
    totalAmount: order.totalAmount,
    discountAmount: order.discountAmount,
    discountReason: order.discountReason,
    paidAmount: order.paidAmount,
    amountDue,
    paymentStatus: getPaymentStatus(order.totalAmount, order.paidAmount),
    qrDataUrl,
    isDuplicate,
  };
}

export async function getOrderReceiptData(args: OrderReceiptArgs): Promise<OrderReceiptDataResult | null> {
  const isDuplicate = args.isDuplicate ?? false;
  const order = await fetchOrderForReceipt(args.tenantId, args.orderId);

  if (!order) {
    return null;
  }

  const receiptData = await buildReceiptData(order, isDuplicate);

  return {
    orderId: order.id,
    orderCode: order.code,
    receiptData,
  };
}

export async function getOrderReceiptPdf(args: OrderReceiptArgs): Promise<OrderReceiptPdfResult | null> {
  const isDuplicate = args.isDuplicate ?? false;
  const order = await fetchOrderForReceipt(args.tenantId, args.orderId);

  if (!order) {
    return null;
  }

  const now = Date.now();
  const key = cacheKey(args.tenantId, args.orderId, isDuplicate);
  const fingerprint = buildFingerprint(order, isDuplicate);

  purgeExpiredCacheEntries(now);
  const cached = receiptPdfCache.get(key);

  if (cached && cached.expiresAt > now && cached.fingerprint === fingerprint) {
    return {
      orderId: order.id,
      orderCode: order.code,
      pdfBuffer: cached.buffer,
      fromCache: true,
    };
  }

  const receiptData = await buildReceiptData(order, isDuplicate);
  const receiptDocument = React.createElement(ReceiptPDF, {
    data: receiptData,
  }) as ReactElement<DocumentProps>;
  const pdfBuffer = new Uint8Array(await renderToBuffer(receiptDocument));

  receiptPdfCache.set(key, {
    fingerprint,
    buffer: pdfBuffer,
    expiresAt: now + RECEIPT_CACHE_TTL_MS,
  });
  enforceCacheLimit();

  return {
    orderId: order.id,
    orderCode: order.code,
    pdfBuffer,
    fromCache: false,
  };
}

export async function warmOrderReceiptPdf(args: OrderReceiptArgs): Promise<boolean> {
  const result = await getOrderReceiptPdf(args);
  return Boolean(result);
}
