export interface ProtectedSharedTableAdmissionInput {
  enabled?: unknown;
  approval?: {
    repository?: unknown;
    ref?: unknown;
    commit?: unknown;
    start?: unknown;
    end?: unknown;
    origin?: unknown;
    deploymentId?: unknown;
    run?: unknown;
  } | null;
  deployment?: object | null;
  run?: object | null;
  now?: unknown;
}

export type ProtectedSharedTableAdmissionResult =
  | Readonly<{ admitted: false }>
  | Readonly<{
      admitted: true;
      origin: string;
      commit: string;
      endsAt: number;
    }>;

export function protectedSharedTableAdmission(
  input?: ProtectedSharedTableAdmissionInput,
): ProtectedSharedTableAdmissionResult;
