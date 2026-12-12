/** Axios client with one error shape and one place to attach the bearer token. */

import axios, { AxiosError, type AxiosRequestConfig } from "axios";

export const TOKEN_STORAGE_KEY = "seatwise.token";
const UNAUTHORIZED_EVENT = "seatwise:unauthorized";

/** Normalised failure the UI can branch on without knowing about Axios. */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api",
  headers: { "Content-Type": "application/json" },
  timeout: 20_000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const normalized = toApiError(error);

    // An expired or revoked token must log the session out - but a failed login attempt
    // must not, which is why only authenticated requests trigger this.
    const hadToken = Boolean(
      (error.config?.headers?.Authorization as string | undefined) ?? null,
    );
    if (normalized.status === 401 && hadToken) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    return Promise.reject(normalized);
  },
);

export function subscribeToUnauthorized(listener: () => void): () => void {
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
}

export function toApiError(error: unknown): ApiError {
  // Axios errors carry their own `code`/`status`/`message`, so they must be parsed before
  // the "already normalised?" check below.
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as
      | { error?: { code?: string; message?: string; details?: unknown } }
      | undefined;

    if (payload?.error) {
      return {
        status: error.response?.status ?? 0,
        code: payload.error.code ?? "UNKNOWN_ERROR",
        message: payload.error.message ?? "The request could not be completed.",
        details: payload.error.details,
      };
    }

    if (!error.response) {
      return {
        status: 0,
        code: "NETWORK_ERROR",
        message: "The Seatwise API could not be reached. Check that the server is running.",
      };
    }

    return {
      status: error.response.status,
      code: "REQUEST_FAILED",
      message: "The request could not be completed. Please try again.",
    };
  }

  // The response interceptor already normalises failures, so callers frequently pass an
  // ApiError back in; returning it unchanged keeps this function idempotent.
  if (isApiError(error)) {
    return error;
  }

  return {
    status: 0,
    code: "UNKNOWN_ERROR",
    message: "Something went wrong. Please try again.",
  };
}

export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    "code" in value &&
    "message" in value
  );
}

/** Thin typed GET helper so services stay one line per endpoint. */
export async function getJson<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const { data } = await api.get<T>(url, config);
  return data;
}
