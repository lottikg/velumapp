export const ERROR_KINDS = [
  "invalidUrl",
  "network",
  "timeout",
  "tls",
  "notJellyfin",
  "unsupportedVersion",
  "invalidCredentials",
  "unauthorized",
  "http",
  "notFound",
  "duplicateServer",
  "keyring",
  "storage",
  "unplayable",
  "forbidden",
  "unsupported",
  "castDevice",
  "update",
  "unknown",
] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];

export interface AppError {
  kind: ErrorKind;
  message: string;
}

/** Normalizes whatever was thrown (Rust command error, Axios error, ...). */
export function toAppError(error: unknown): AppError {
  if (typeof error === "object" && error !== null) {
    // Axios errors keep the original command error in `cause`.
    const source = "cause" in error && error.cause ? error.cause : error;
    const { kind, message } = source as Partial<AppError>;
    if (kind && (ERROR_KINDS as readonly string[]).includes(kind)) {
      return { kind, message: message ?? "" };
    }
    const status = (error as { response?: { status?: number } }).response?.status;
    if (status) {
      return { kind: status === 401 ? "unauthorized" : "http", message: `HTTP ${status}` };
    }
  }
  return { kind: "unknown", message: error instanceof Error ? error.message : String(error) };
}
