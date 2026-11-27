export const API = "https://omprakash-1.onrender.com/api/tasks";
export const AUTH_API = "https://omprakash-1.onrender.com/api/auth";
export const HABITS_API = "https://omprakash-1.onrender.com/api/habits";
export const FOCUS_SESSIONS_API = "https://omprakash-1.onrender.com/api/focus-sessions";
export const EXPORT_API = "https://omprakash-1.onrender.com/api/export";

let authToken = "";

export function setAuthToken(token) {
  authToken = token || "";
}

export async function authenticatedFetch(url, options = {}, fetcher = globalThis.fetch) {
  if (typeof fetcher !== "function") {
    throw new Error("Fetch is not available in this environment.");
  }

  return fetcher(url, {
    ...options,
    headers: {
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers || {})
    }
  });
}

export async function request(url = API, options = {}, fetcher = globalThis.fetch) {
  const response = await authenticatedFetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  }, fetcher);

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const requestError = new Error(error.message || "Request failed");
    requestError.status = response.status;
    throw requestError;
  }

  if (response.status === 204) return null;
  return response.json();
}

export async function authRequest(url, options = {}, fetcher = globalThis.fetch) {
  if (typeof fetcher !== "function") {
    throw new Error("Fetch is not available in this environment.");
  }

  const response = await fetcher(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const requestError = new Error(data.message || "Authentication failed.");
    requestError.status = response.status;
    throw requestError;
  }
  return data;
}
