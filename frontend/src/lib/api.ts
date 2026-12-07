import type { Appointment, User } from "@/types/medislot";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string
  ) {
    super(message ?? code);
  }
}

async function request<T>(
  path: string,
  token?: string,
  init?: RequestInit
): Promise<T> {
  if (!baseUrl || baseUrl.includes("example.execute-api")) {
    throw new ApiError(
      0,
      "API_NOT_CONFIGURED",
      "Set NEXT_PUBLIC_API_BASE_URL to your API Gateway URL."
    );
  }
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the MediSlot API. Check network connectivity and API Gateway deployment/CORS."
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code ?? "REQUEST_FAILED",
      data?.error?.message
    );
  }
  return data as T;
}

export interface AppointmentStatusCounts {
  total: number;
  BOOKED: number;
  CONFIRMED: number;
  COMPLETED: number;
  CANCELLED: number;
}

export interface AppointmentListResponse {
  items: Appointment[];
  total?: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
  counts?: AppointmentStatusCounts;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", undefined, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (body: {
    name: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
  }) =>
    request<{ user: User; message: string }>("/auth/register", undefined, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  registerDoctor: (body: {
    name: string;
    email: string;
    phone: string;
    medicalRegistrationNumber: string;
    qualification: string;
    specialization: string;
    yearsOfExperience: number;
    password: string;
    confirmPassword: string;
  }) =>
    request<{ user: User; message: string }>(
      "/auth/register/doctor",
      undefined,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),
  adminDoctors: (token: string, status?: string) =>
    request<{ items: User[] }>(
      `/admin/doctors${status ? `?status=${encodeURIComponent(status)}` : ""}`,
      token
    ),
  adminApproveDoctor: (
    token: string,
    id: string,
    decision: "APPROVED" | "REJECTED",
    notes?: string
  ) =>
    request<{ user: User; message: string }>(
      `/admin/doctors/${encodeURIComponent(id)}/approval`,
      token,
      {
        method: "PATCH",
        body: JSON.stringify({ decision, ...(notes ? { notes } : {}) }),
      }
    ),
  adminCreateUser: (
    token: string,
    body: {
      name: string;
      email: string;
      phone: string;
      password: string;
      confirmPassword: string;
    }
  ) =>
    request<{ user: User; message: string }>("/admin/users", token, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  appointments: (token: string, query = "") =>
    request<AppointmentListResponse>(`/appointments${query}`, token),
  doctors: (token: string) => request<{ items: User[] }>("/doctors", token),
  create: (
    token: string,
    body: {
      doctorId: string;
      appointmentDate: string;
      appointmentTime: string;
      reason?: string;
    }
  ) =>
    request<{ appointmentId: string; status: string; slotKey?: string }>(
      "/appointments",
      token,
      { method: "POST", body: JSON.stringify(body) }
    ),
  update: (token: string, id: string, body: Record<string, unknown>) =>
    request(`/appointments/${encodeURIComponent(id)}`, token, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  cancel: (token: string, id: string) =>
    request(`/appointments/${encodeURIComponent(id)}`, token, {
      method: "DELETE",
    }),
  uploadUrl: (
    token: string,
    id: string,
    type: "id-proof" | "prescription",
    file: Pick<File, "name" | "type" | "size">
  ) =>
    request<{ key: string; uploadUrl: string; expiresInSeconds: number }>(
      `/appointments/${encodeURIComponent(id)}/${type}/upload-url`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      }
    ),
  downloadUrl: (
    token: string,
    id: string,
    type: "id-proof" | "prescription"
  ) =>
    request<{ key: string; downloadUrl: string; expiresInSeconds: number }>(
      `/appointments/${encodeURIComponent(id)}/${type}/download-url`,
      token
    ),
};
