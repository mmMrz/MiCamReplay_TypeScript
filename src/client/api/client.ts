import type {
  ApiErrorBody,
  BrowseResponse,
  DeviceHoursResponse,
  HourDetailResponse,
  LibraryResponse,
  SettingsResponse,
} from "../../shared/contracts";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== "object" || !("error" in value)) {
    return false;
  }
  const error = (value as { error?: unknown }).error;
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      "message" in error &&
      typeof error.code === "string" &&
      typeof error.message === "string",
  );
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "无法连接本地录像服务，请确认服务仍在运行。",
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload: unknown = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    if (isApiErrorBody(payload)) {
      throw new ApiClientError(
        response.status,
        payload.error.code,
        payload.error.message,
        payload.error.details,
      );
    }
    throw new ApiClientError(
      response.status,
      "REQUEST_FAILED",
      `请求失败（HTTP ${response.status}）。`,
    );
  }

  return payload as T;
}

export const api = {
  getSettings(signal?: AbortSignal): Promise<SettingsResponse> {
    return requestJson("/api/settings", signal ? { signal } : {});
  },

  setLibraryPath(libraryPath: string): Promise<LibraryResponse> {
    return requestJson("/api/settings/library", {
      method: "PUT",
      body: JSON.stringify({ path: libraryPath }),
    });
  },

  getLibrary(signal?: AbortSignal): Promise<LibraryResponse> {
    return requestJson("/api/library", signal ? { signal } : {});
  },

  getDeviceHours(
    deviceId: string,
    signal?: AbortSignal,
  ): Promise<DeviceHoursResponse> {
    return requestJson(
      `/api/devices/${encodeURIComponent(deviceId)}/hours`,
      signal ? { signal } : {},
    );
  },

  getHourDetail(
    deviceId: string,
    hourId: string,
    signal?: AbortSignal,
  ): Promise<HourDetailResponse> {
    return requestJson(
      `/api/devices/${encodeURIComponent(deviceId)}/hours/${encodeURIComponent(hourId)}`,
      signal ? { signal } : {},
    );
  },

  browse(
    directoryPath?: string,
    signal?: AbortSignal,
  ): Promise<BrowseResponse> {
    const query = directoryPath
      ? `?path=${encodeURIComponent(directoryPath)}`
      : "";
    return requestJson(`/api/fs/browse${query}`, signal ? { signal } : {});
  },
};

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.details
      ? `${error.message} ${error.details}`
      : error.message;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return "";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "发生了未知错误。";
}
