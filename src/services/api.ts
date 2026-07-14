const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

// ── Token management ──
let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

function loadAccessToken(): void {
    if (typeof window !== "undefined" && !accessToken) {
        accessToken = localStorage.getItem("access_token");
    }
}

async function refreshAccessToken(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) return false;

    try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!response.ok) return false;

        const data = await response.json();
        localStorage.setItem("access_token", data.access_token);
        if (data.refresh_token) {
            localStorage.setItem("refresh_token", data.refresh_token);
        }
        accessToken = data.access_token;
        return true;
    } catch {
        return false;
    }
}

export async function getValidToken(): Promise<string | null> {
    loadAccessToken();
    if (accessToken) return accessToken;

    const refreshed = await refreshAccessToken();
    return refreshed ? accessToken : null;
}

// ── Request wrapper ──
interface RequestOptions {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
}

async function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const token = await getValidToken();

    const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...options.headers,
    };

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    let response = await fetch(`${API_BASE}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
    });

    if (response.status === 401 && token) {
        if (!refreshPromise) {
            refreshPromise = refreshAccessToken().finally(() => {
                refreshPromise = null;
            });
        }

        const refreshOk = await refreshPromise;
        if (refreshOk && accessToken) {
            headers["Authorization"] = `Bearer ${accessToken}`;
            response = await fetch(`${API_BASE}${path}`, {
                method: options.method || "GET",
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined,
            });
        }

        if (response.status === 401) {
            if (typeof window !== "undefined") {
                localStorage.removeItem("access_token");
                localStorage.removeItem("refresh_token");
                window.location.href = "/login";
            }
            throw { status: 401, detail: "Session expired. Please log in again." };
        }
    }

    if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: "Request failed" }));
        throw { status: response.status, ...error };
    }

    return response.json();
}

export const api = {
    post: async <T = unknown>(path: string, body: unknown): Promise<T> => {
        return request<T>(path, { method: "POST", body });
    },
    get: async <T = unknown>(path: string): Promise<T> => {
        return request<T>(path, { method: "GET" });
    },
    del: async <T = unknown>(path: string): Promise<T> => {
        return request<T>(path, { method: "DELETE" });
    },
    put: async <T = unknown>(path: string, body: unknown): Promise<T> => {
        return request<T>(path, { method: "PUT", body });
    },
};