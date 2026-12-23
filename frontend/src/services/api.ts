type RequestOptions = {
  token?: string;
  method?: string;
  body?: unknown;
};

const SERVER_UNAVAILABLE = "Không thể kết nối đến máy chủ. Vui lòng kiểm tra backend và thử lại.";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, method = "GET", body } = options;
  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(SERVER_UNAVAILABLE);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof data === "object" && data !== null && "detail" in data
      ? data.detail
      : undefined;
    throw new ApiError(
      typeof detail === "string" ? detail : "Không thể thực hiện yêu cầu. Vui lòng thử lại.",
      response.status,
    );
  }

  return data as T;
}
