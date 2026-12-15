/**
 * Shared Feature Flags for Direct Answers (T05 / Mục 8 Rollback Controls).
 * Both flags default to `false` in shared production builds so rollback is immediate.
 * Uses direct static `process.env.EXPO_PUBLIC_*` member expressions so Metro / Expo
 * inline env replacement works cleanly without dynamic `env[key]` lookups or `import.meta`.
 * Zero local dependencies.
 */

export interface DirectAnswerFeatureFlags {
  compactDirectAnswerEnabled: boolean;
  publicCatalogCardEnabled: boolean;
}

export const DEFAULT_DIRECT_ANSWER_FLAGS: Readonly<DirectAnswerFeatureFlags> = Object.freeze({
  compactDirectAnswerEnabled: false,
  publicCatalogCardEnabled: false,
});

export const DIRECT_ANSWER_DISPLAY_VERSION = '2026-12-15.da-v2';

let runtimeFlagsOverride: Partial<DirectAnswerFeatureFlags> | null = null;

export function parseFlagBool(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes' || v === 'on') return true;
  if (v === 'false' || v === '0' || v === 'no' || v === 'off') return false;
  return undefined;
}

export function resolveDirectAnswerFlags(
  override?: Partial<DirectAnswerFeatureFlags> | null
): DirectAnswerFeatureFlags {
  // Static member access required by Expo / Metro inline babel plugin for EXPO_PUBLIC_*
  const envExpoCompact =
    typeof process !== 'undefined' && process.env
      ? parseFlagBool(process.env.EXPO_PUBLIC_COMPACT_DIRECT_ANSWER)
      : undefined;
  const envExpoCatalog =
    typeof process !== 'undefined' && process.env
      ? parseFlagBool(process.env.EXPO_PUBLIC_PUBLIC_CATALOG_CARD)
      : undefined;
  const envViteCompact =
    typeof process !== 'undefined' && process.env
      ? parseFlagBool(process.env.VITE_COMPACT_DIRECT_ANSWER)
      : undefined;
  const envViteCatalog =
    typeof process !== 'undefined' && process.env
      ? parseFlagBool(process.env.VITE_PUBLIC_CATALOG_CARD)
      : undefined;

  return {
    compactDirectAnswerEnabled:
      override?.compactDirectAnswerEnabled ??
      runtimeFlagsOverride?.compactDirectAnswerEnabled ??
      envExpoCompact ??
      envViteCompact ??
      DEFAULT_DIRECT_ANSWER_FLAGS.compactDirectAnswerEnabled,
    publicCatalogCardEnabled:
      override?.publicCatalogCardEnabled ??
      runtimeFlagsOverride?.publicCatalogCardEnabled ??
      envExpoCatalog ??
      envViteCatalog ??
      DEFAULT_DIRECT_ANSWER_FLAGS.publicCatalogCardEnabled,
  };
}

export function setRuntimeDirectAnswerFlagsOverride(
  override: Partial<DirectAnswerFeatureFlags> | null
): void {
  runtimeFlagsOverride = override ? { ...override } : null;
}

export function getDirectAnswerFlagsKey(flags: DirectAnswerFeatureFlags): string {
  return `compact=${flags.compactDirectAnswerEnabled ? 1 : 0}|catalog=${flags.publicCatalogCardEnabled ? 1 : 0}|v=${DIRECT_ANSWER_DISPLAY_VERSION}`;
}
