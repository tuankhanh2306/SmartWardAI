/**
 * Shared Feature Flags for Direct Answers (T05 / Mục 8 Rollback Controls).
 * Both flags default to `false` in shared production builds so rollback is immediate.
 * Tests, isolated benchmarks, and opt-in previews can enable either or both independently.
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

export const DIRECT_ANSWER_DISPLAY_VERSION = '2026-12-15.da-v1';

let runtimeFlagsOverride: Partial<DirectAnswerFeatureFlags> | null = null;

function parseEnvBool(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes' || v === 'on') return true;
  if (v === 'false' || v === '0' || v === 'no' || v === 'off') return false;
  return undefined;
}

function readEnvFlag(keys: string[]): boolean | undefined {
  const envObj =
    typeof process !== 'undefined' && process && process.env
      ? (process.env as Record<string, string | undefined>)
      : undefined;
  if (envObj) {
    for (const key of keys) {
      const parsed = parseEnvBool(envObj[key]);
      if (parsed !== undefined) return parsed;
    }
  }

  try {
    // Vite import.meta.env lookup when bundled in Web
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    if (metaEnv) {
      for (const key of keys) {
        const parsed = parseEnvBool(metaEnv[key]);
        if (parsed !== undefined) return parsed;
      }
    }
  } catch {
    // Ignore when not in ESM module context
  }
  return undefined;
}

export function resolveDirectAnswerFlags(
  override?: Partial<DirectAnswerFeatureFlags> | null
): DirectAnswerFeatureFlags {
  const envCompact = readEnvFlag(['EXPO_PUBLIC_COMPACT_DIRECT_ANSWER', 'VITE_COMPACT_DIRECT_ANSWER']);
  const envCatalog = readEnvFlag(['EXPO_PUBLIC_PUBLIC_CATALOG_CARD', 'VITE_PUBLIC_CATALOG_CARD']);

  return {
    compactDirectAnswerEnabled:
      override?.compactDirectAnswerEnabled ??
      runtimeFlagsOverride?.compactDirectAnswerEnabled ??
      envCompact ??
      DEFAULT_DIRECT_ANSWER_FLAGS.compactDirectAnswerEnabled,
    publicCatalogCardEnabled:
      override?.publicCatalogCardEnabled ??
      runtimeFlagsOverride?.publicCatalogCardEnabled ??
      envCatalog ??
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
