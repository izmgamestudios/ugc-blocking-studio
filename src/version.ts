// src/version.ts
// Release identity shown in the UI. The number comes from package.json at build time.

export const APP_VERSION: string = __APP_VERSION__;

/** "1.0.0-beta.1" → { short: "v1.0", channel: "Beta" }. */
export function releaseLabel(version: string = APP_VERSION): { short: string; channel: string | null } {
  const m = /^(\d+)\.(\d+)\.\d+(?:-([a-z]+)(?:\.\d+)?)?$/i.exec(version);
  if (!m) return { short: `v${version}`, channel: null };
  const ch = m[3] ? m[3][0].toUpperCase() + m[3].slice(1).toLowerCase() : null;
  return { short: `v${m[1]}.${m[2]}`, channel: ch };
}

/** Public channel wording for the early-access program. */
export const EARLY_ACCESS = 'Erken erişim';
