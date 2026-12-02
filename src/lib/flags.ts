// Build-time feature flags (Vite env). Defaults are the App Store-safe configuration.

/**
 * Casino-style slot machine games. OFF by default: slot reels, jackpots and wagering language read as
 * gambling to App Review and to Apple's editors (decision D12). The code is kept so it can be re-enabled
 * for a non-store build with VITE_ENABLE_SLOT_GAMES=true.
 */
export const SLOT_GAMES_ENABLED = import.meta.env.VITE_ENABLE_SLOT_GAMES === "true";
