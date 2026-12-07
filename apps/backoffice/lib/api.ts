import { getSession } from "./auth";

export class ApiError extends Error {
  status: number;
  /** The whole error body, for screens that show more than the message (an import's problems, an undo's blockers). */
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = getSession();
  if (!session) throw new ApiError("Not logged in", 401);

  const response = await fetch(`${session.apiBaseUrl.replace(/\/+$/, "")}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.accessToken}`,
      ...options.headers,
    },
  });

  const json: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof json === "object" && json && "message" in json && typeof (json as { message: unknown }).message === "string"
        ? (json as { message: string }).message
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status, json);
  }
  return json as T;
}

export const apiGet = <T>(path: string) => apiFetch<T>(path, { method: "GET" });
export const apiPost = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
export const apiPatch = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "PATCH", body: JSON.stringify(body) });
export const apiPut = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "PUT", body: JSON.stringify(body) });
/** Sends a file as the raw request body (not JSON) - used for photo uploads, where the API reads the image off the stream. */
export const apiUploadFile = <T>(path: string, file: File) =>
  apiFetch<T>(path, { method: "POST", headers: { "Content-Type": file.type }, body: file });
export const apiDelete = <T>(path: string) => apiFetch<T>(path, { method: "DELETE" });

export interface BusinessChoice {
  id: string;
  name: string;
}

/** The account belongs to more than one business: the person picks which one to sign in to. */
export class ChooseBusinessError extends Error {
  constructor(public readonly businesses: BusinessChoice[]) {
    super("Choose a business");
    this.name = "ChooseBusinessError";
  }
}

/** Login doesn't have a session yet - takes the API base URL directly instead of reading it from getSession(). */
export async function login(apiBaseUrl: string, email: string, password: string, organizationId?: string): Promise<{ accessToken: string }> {
  const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, ...(organizationId ? { organizationId } : {}) }),
  });
  const json: unknown = await response.json().catch(() => ({}));
  const choices = (json as { organizations?: BusinessChoice[] }).organizations;
  if (response.status === 409 && Array.isArray(choices) && choices.length > 0) throw new ChooseBusinessError(choices);
  if (!response.ok) {
    const message =
      typeof json === "object" && json && "message" in json && typeof (json as { message: unknown }).message === "string"
        ? (json as { message: string }).message
        : `Login failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return json as { accessToken: string };
}

/**
 * Same "no session yet" situation as login() above - called right after
 * login() succeeds but before setSession() runs, to learn the org's
 * industryType for gating vertical nav (components/nav.tsx) without a
 * second round trip once the session exists.
 */
export async function getOrganization(apiBaseUrl: string, accessToken: string): Promise<{ industryType: string }> {
  const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/organizations/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const json: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof json === "object" && json && "message" in json && typeof (json as { message: unknown }).message === "string"
        ? (json as { message: string }).message
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return json as { industryType: string };
}

/** For the signed-out password screens: posts to the API with no session. */
export async function publicPost<T>(apiBaseUrl: string, path: string, body: unknown): Promise<T> {
  const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const raw = typeof json === "object" && json && "message" in json ? (json as { message: unknown }).message : null;
    const message = Array.isArray(raw) ? raw.join(", ") : typeof raw === "string" ? raw : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return json as T;
}
