import { auth } from "./firebase.js";

export interface CloudFetchResult<T> {
  ok: boolean;
  data: T | null;
  error?: string;
  status?: number;
}

export interface ProfessorBackendHealth {
  ok: boolean;
  aiConfigured?: boolean;
  database?: string;
  latencyMs?: number;
  error?: string;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const checkProfessorBackendHealth = async (): Promise<ProfessorBackendHealth> => {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  try {
    const res = await fetchWithTimeout("/api/health", { cache: "no-store" }, 5000);
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("application/json")) {
      return {
        ok: false,
        error: `Backend health check returned HTTP ${res.status} (${contentType || "non-JSON"})`,
      };
    }
    const payload = await res.json();
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - start)
    );
    return {
      ok: Boolean(payload?.ok),
      aiConfigured: Boolean(payload?.aiConfigured),
      database: typeof payload?.database === "string" ? payload.database : undefined,
      latencyMs,
      error: payload?.aiConfigured === false ? "GEMINI_API_KEY is not configured on the backend server." : undefined,
    };
  } catch (err: any) {
    const isTimeout = err?.name === "AbortError";
    return {
      ok: false,
      error: isTimeout
        ? "Backend health check timed out after 5s."
        : err?.message || "Unable to reach backend cloud API.",
    };
  }
};

export const getRoadmapFromCloud = async (): Promise<any[] | null> => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return null;
    const response = await fetchWithTimeout("/api/roadmap", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    if (response.ok) {
      return await response.json();
    }
    return null;
  } catch (error) {
    console.error("Failed to fetch roadmap from db:", error);
    return null;
  }
};

export const saveRoadmapToCloud = async (items: any[]) => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const response = await fetchWithTimeout("/api/roadmap", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ items })
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
  } catch (error) {
    console.error("Failed to save roadmap to db:", error);
  }
};

export const getChatHistoryFromCloudDetailed = async (): Promise<CloudFetchResult<any[]>> => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      return { ok: true, data: [] };
    }
    const response = await fetchWithTimeout("/api/chat", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    }, 6500);
    if (!response.ok) {
      let msg = `Cloud chat history returned HTTP ${response.status}`;
      try {
        const errBody = await response.json();
        if (errBody?.error) msg = String(errBody.error);
      } catch {}
      return { ok: false, data: null, status: response.status, error: msg };
    }
    const data = await response.json();
    return { ok: true, data: Array.isArray(data) ? data : [] };
  } catch (error: any) {
    const isTimeout = error?.name === "AbortError";
    const msg = isTimeout
      ? "Timed out loading chat history from Cloud SQL."
      : error?.message || "Network error loading chat history from cloud.";
    console.error("Failed to fetch chat history from db:", error);
    return { ok: false, data: null, error: msg };
  }
};

export const getChatHistoryFromCloud = async (): Promise<any[] | null> => {
  const res = await getChatHistoryFromCloudDetailed();
  return res.ok ? res.data : null;
};

export const saveChatHistoryToCloud = async (history: any[]) => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const response = await fetchWithTimeout("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ history })
    }, 6500);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
  } catch (error) {
    console.error("Failed to save chat history to db:", error);
  }
};

