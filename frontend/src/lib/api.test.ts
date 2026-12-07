import { afterEach, describe, expect, it, vi } from "vitest";

describe("frontend api client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("handles login, CRUD, search/filter queries, and 401/403/409 errors", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://api.medislot.test");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { api, ApiError } = await import("./api");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: "jwt-token",
          user: { userId: "pat_1", name: "Asha", email: "asha@medislot.in", role: "PATIENT", mobile: "+91", createdAt: "" },
        }),
        { status: 200 }
      )
    );
    const loginRes = await api.login("asha@medislot.in", "StrongPass123!");
    expect(loginRes.token).toBe("jwt-token");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: "SLOT_NOT_AVAILABLE", message: "Slot Not Available" } }),
        { status: 409 }
      )
    );
    await expect(
      api.create("jwt-token", {
        doctorId: "doc_1",
        appointmentDate: "2026-12-10",
        appointmentTime: "10:00",
      })
    ).rejects.toMatchObject({ status: 409, code: "SLOT_NOT_AVAILABLE", message: "Slot Not Available" });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 })
    );
    const listRes = await api.appointments("jwt-token", "?status=BOOKED&page=1");
    expect(listRes.items).toEqual([]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "https://api.medislot.test/appointments?status=BOOKED&page=1",
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: "Bearer jwt-token" }),
      })
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), { status: 403 })
    );
    await expect(api.cancel("jwt-token", "apt_other")).rejects.toBeInstanceOf(ApiError);

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(api.login("asha@medislot.in", "StrongPass123!")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: { userId: "usr_pat_1", name: "Asha", email: "asha@medislot.in", role: "PATIENT", mobile: "", createdAt: "" },
          message: "Account created successfully. Please sign in.",
        }),
        { status: 201 }
      )
    );
    const regOk = await api.register({
      name: "Asha",
      email: "asha@medislot.in",
      phone: "+919800000001",
      password: "PatientPass123",
      confirmPassword: "PatientPass123",
    });
    expect(regOk.user.role).toBe("PATIENT");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "EMAIL_ALREADY_EXISTS", message: "An account with this email already exists." },
        }),
        { status: 409 }
      )
    );
    await expect(
      api.register({
        name: "Asha",
        email: "asha@medislot.in",
        phone: "+919800000001",
        password: "PatientPass123",
        confirmPassword: "PatientPass123",
      })
    ).rejects.toMatchObject({ status: 409, code: "EMAIL_ALREADY_EXISTS" });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: { userId: "usr_doc_1", name: "Dr. Rao", email: "rao@medislot.in", role: "DOCTOR", accountStatus: "PENDING_APPROVAL", mobile: "+919800000002", createdAt: "" },
          message: "Doctor registration submitted.",
        }),
        { status: 201 }
      )
    );
    const docReg = await api.registerDoctor({
      name: "Dr. Rao",
      email: "rao@medislot.in",
      phone: "+919800000002",
      medicalRegistrationNumber: "MCI-2026-1001",
      qualification: "MBBS, MD",
      specialization: "Cardiology",
      yearsOfExperience: 8,
      password: "DoctorPass123",
      confirmPassword: "DoctorPass123",
    });
    expect(docReg.user.accountStatus).toBe("PENDING_APPROVAL");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: { userId: "usr_doc_1", role: "DOCTOR", accountStatus: "APPROVED" },
          message: "Doctor approved.",
        }),
        { status: 200 }
      )
    );
    const approved = await api.adminApproveDoctor("admin-jwt", "usr_doc_1", "APPROVED");
    expect(approved.user.accountStatus).toBe("APPROVED");
  });
});
