-- Isolation Multi-Tenant des paiements Wave par pressing
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "wavePaymentLink" TEXT;

-- Migration sans perte : déplace les liens marchands Wave (pay.wave.com/m/...) précédemment saisis dans "waveNumber" vers "wavePaymentLink"
UPDATE "Tenant"
SET
  "wavePaymentLink" = CASE
    WHEN TRIM("waveNumber") ILIKE 'https://%' THEN TRIM("waveNumber")
    WHEN TRIM("waveNumber") ILIKE 'http://%' THEN REGEXP_REPLACE(TRIM("waveNumber"), '^http://', 'https://', 'i')
    ELSE 'https://' || TRIM("waveNumber")
  END,
  "waveNumber" = NULL
WHERE "wavePaymentLink" IS NULL
  AND "waveNumber" IS NOT NULL
  AND (
    TRIM("waveNumber") ILIKE 'https://pay.wave.com/m/%'
    OR TRIM("waveNumber") ILIKE 'http://pay.wave.com/m/%'
    OR TRIM("waveNumber") ILIKE 'pay.wave.com/m/%'
  );
