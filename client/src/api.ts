const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export interface CreatePasteInput {
  content: string;
  ttl_seconds?: number;
  max_views?: number;
}

export interface CreatePasteResponse {
  id: string;
  url: string;
}

export interface PasteResponse {
  id: string;
  content: string;
  remaining_views: number | null;
  expires_at: string | null;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function createPaste(
  input: CreatePasteInput
): Promise<CreatePasteResponse> {
  const res = await fetch(`${API_BASE}/api/pastes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || "Failed to create paste", res.status);
  }
  return data as CreatePasteResponse;
}

const inFlightGets = new Map<string, Promise<PasteResponse>>();

export function getPaste(id: string): Promise<PasteResponse> {
  const existing = inFlightGets.get(id);
  if (existing) return existing;

  const promise = (async () => {
    const res = await fetch(
      `${API_BASE}/api/pastes/${encodeURIComponent(id)}`
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(
        data.error || "Paste not found or expired",
        res.status
      );
    }
    return data as PasteResponse;
  })().finally(() => {
    setTimeout(() => inFlightGets.delete(id), 100);
  });

  inFlightGets.set(id, promise);
  return promise;
}
