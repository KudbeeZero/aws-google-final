// Purchase provider abstraction (P4). The paywall only talks to this interface, so the real StoreKit
// integration (RevenueCat's Capacitor plugin) can be dropped in later without touching any UI.
//
// Until the Apple Developer account and App Store Connect products exist there is no real provider: the stub
// reports "unavailable" and never fakes a purchase. Entitlements are only ever granted by the server
// (RevenueCat webhook), never by the client.

export interface Offering {
  id: string; // App Store product id
  title: string;
  priceLabel: string; // already localised by the store, e.g. "$4.99 / month"
  period: "month" | "year";
  trialLabel?: string;
}

export interface PurchaseProvider {
  readonly name: string;
  isAvailable(): boolean;
  /** Why purchases are not available, shown to the learner. */
  unavailableReason(): string;
  getOfferings(): Promise<Offering[]>;
  purchase(offeringId: string, uid: string): Promise<"purchased" | "cancelled">;
  restore(uid: string): Promise<"restored" | "nothing">;
}

const stub: PurchaseProvider = {
  name: "none",
  isAvailable: () => false,
  unavailableReason: () => "Subscriptions open with the iOS app launch. Everything free today stays free.",
  getOfferings: async () => [],
  purchase: async () => {
    throw new Error("Purchases are not available yet.");
  },
  restore: async () => "nothing",
};

let provider: PurchaseProvider = stub;

export const getPurchaseProvider = (): PurchaseProvider => provider;

/** Called once at startup by the native shell when a real provider is configured. */
export const registerPurchaseProvider = (p: PurchaseProvider): void => {
  provider = p;
};
