export const WAVE_UNCONFIGURED_MESSAGE =
  "Paiement Wave non configuré pour ce pressing. Veuillez régler en espèces à la livraison ou au comptoir.";

const WAVE_MERCHANT_PATH_REGEX = /^\/m\/[A-Za-z0-9_-]{3,}(\/.*)?$/i;

/**
 * Valide et normalise strictement un lien de paiement marchand Wave Business (`https://pay.wave.com/m/...`).
 * Rejette tout autre domaine, protocole non-HTTPS, chemin hors `/m/...` ou identifiant intégré dans l'URL.
 */
export function normalizeWavePaymentLink(raw: string | null | undefined): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  const looksLikeMerchantUrl =
    /^https:\/\//i.test(trimmed) || /^pay\.wave\.com\/m\//i.test(trimmed);
  if (!looksLikeMerchantUrl) return null;

  try {
    const candidate = /^https:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.hostname.toLowerCase() !== "pay.wave.com") return null;
    if (!WAVE_MERCHANT_PATH_REGEX.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Valide un numéro de téléphone Wave optionnel (chiffres uniquement, pas d'URL).
 */
export function isValidWavePhoneNumber(raw: string | null | undefined): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return true;

  const lower = trimmed.toLowerCase();
  if (
    lower.includes("http") ||
    lower.includes("://") ||
    lower.includes("/") ||
    lower.includes("wave.com")
  ) {
    return false;
  }

  if (!/^[+0-9\s()-]{6,30}$/.test(trimmed)) {
    return false;
  }

  return trimmed.replace(/\D/g, "").length >= 8;
}

/**
 * Résout exclusivement le lien de paiement Wave configuré par le pressing.
 * Ne bascule JAMAIS sur un lien global, une variable d'environnement plateforme ou un numéro de téléphone.
 */
export function resolveTenantWavePaymentLink(
  tenant: { wavePaymentLink?: string | null; waveNumber?: string | null } | null | undefined
): string | null {
  if (!tenant) return null;
  const dedicated = normalizeWavePaymentLink(tenant.wavePaymentLink);
  if (dedicated) return dedicated;

  // Compatibilité transitoire si un ancien lien marchand pay.wave.com/m/... se trouve encore dans waveNumber avant migration SQL
  return normalizeWavePaymentLink(tenant.waveNumber);
}

/**
 * Extrait le numéro de téléphone Wave informatif du pressing (uniquement si ce n'est pas une URL).
 */
export function resolveTenantWavePhoneNumber(
  tenant: { waveNumber?: string | null } | null | undefined
): string | null {
  const trimmed = (tenant?.waveNumber || "").trim();
  if (!trimmed) return null;
  if (normalizeWavePaymentLink(trimmed) !== null) return null;
  if (!isValidWavePhoneNumber(trimmed)) return null;
  return trimmed;
}
