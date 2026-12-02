// In the native iOS shell the web bundle is served from capacitor://localhost, so relative
// "/api/*" calls must be routed to the hosted backend. On the web (same origin) this is a no-op.
const apiBase = ((import.meta as any).env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "");

if (apiBase && typeof window !== "undefined") {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === "string" && input.startsWith("/api")) {
      return nativeFetch(apiBase + input, init);
    }
    return nativeFetch(input, init);
  };
}

export {};
