"use client";

import React, {
  createContext,
  useContext,
  useSyncExternalStore,
} from "react";
import {
  SEED_APPOINTMENTS,
  SEED_DOCTORS,
  SEED_USERS,
  buildSlotKey,
} from "@/lib/mockData";
import type {
  Appointment,
  AppointmentInput,
  AppointmentStatus,
  User,
  UserRole,
} from "@/types/medislot";

const STORAGE_USER_KEY = "medislot_current_user_v1";
const STORAGE_APTS_KEY = "medislot_appointments_v1";

interface SaveResult {
  ok: boolean;
  error?: string;
  appointment?: Appointment;
}

interface StoreSnapshot {
  currentUser: User;
  appointments: Appointment[];
}

interface MediSlotContextValue {
  currentUser: User;
  doctors: User[];
  appointments: Appointment[];
  signInDemo: (email: string, role: UserRole) => void;
  switchRolePreview: (role: UserRole) => void;
  signOut: () => void;
  createAppointment: (input: AppointmentInput) => SaveResult;
  updateAppointment: (
    appointmentId: string,
    input: AppointmentInput
  ) => SaveResult;
  updateAppointmentStatus: (
    appointmentId: string,
    status: AppointmentStatus
  ) => SaveResult;
  isSlotTaken: (
    doctorId: string,
    appointmentDate: string,
    appointmentTime: string,
    excludeAppointmentId?: string
  ) => boolean;
  getDoctorName: (doctorId: string) => string;
}

const SERVER_SNAPSHOT: StoreSnapshot = {
  currentUser: SEED_USERS[0],
  appointments: SEED_APPOINTMENTS,
};

let clientSnapshot: StoreSnapshot = SERVER_SNAPSHOT;
let initializedFromStorage = false;
const listeners = new Set<() => void>();

function readSnapshotFromStorage(): StoreSnapshot {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  let user = SEED_USERS[0];
  let appointments = SEED_APPOINTMENTS;

  try {
    const savedUser = window.localStorage.getItem(STORAGE_USER_KEY);
    if (savedUser) {
      const parsed = JSON.parse(savedUser) as User;
      if (parsed?.userId && parsed?.role) {
        user = parsed;
      }
    }
    const savedApts = window.localStorage.getItem(STORAGE_APTS_KEY);
    if (savedApts) {
      const parsedApts = JSON.parse(savedApts) as Appointment[];
      if (Array.isArray(parsedApts) && parsedApts.length > 0) {
        appointments = parsedApts;
      }
    }
  } catch {
    // Fallback to seed snapshot if localStorage is unavailable or corrupt.
  }

  return { currentUser: user, appointments };
}

function getClientSnapshot(): StoreSnapshot {
  if (!initializedFromStorage && typeof window !== "undefined") {
    initializedFromStorage = true;
    clientSnapshot = readSnapshotFromStorage();
  }
  return clientSnapshot;
}

function getServerSnapshot(): StoreSnapshot {
  return SERVER_SNAPSHOT;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitUpdate(next: StoreSnapshot) {
  clientSnapshot = next;
  listeners.forEach((listener) => listener());
}

const MediSlotContext = createContext<MediSlotContextValue | null>(null);

function pickDefaultUserForRole(role: UserRole): User {
  return SEED_USERS.find((u) => u.role === role) ?? SEED_USERS[0];
}

export function MediSlotProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  const persistAppointments = (nextAppointments: Appointment[]) => {
    try {
      window.localStorage.setItem(
        STORAGE_APTS_KEY,
        JSON.stringify(nextAppointments)
      );
    } catch {
      // Ignore storage quota errors in preview mode.
    }
    emitUpdate({ ...getClientSnapshot(), appointments: nextAppointments });
  };

  const persistUser = (user: User) => {
    try {
      window.localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage quota errors in preview mode.
    }
    emitUpdate({ ...getClientSnapshot(), currentUser: user });
  };

  const signInDemo = (email: string, role: UserRole) => {
    const normalized = email.trim().toLowerCase();
    const matched = SEED_USERS.find(
      (u) => u.email.toLowerCase() === normalized && u.role === role
    );
    if (matched) {
      persistUser(matched);
      return;
    }
    const baseUser = pickDefaultUserForRole(role);
    persistUser({
      ...baseUser,
      email: normalized || baseUser.email,
    });
  };

  const switchRolePreview = (role: UserRole) => {
    persistUser(pickDefaultUserForRole(role));
  };

  const signOut = () => {
    try {
      window.localStorage.removeItem(STORAGE_USER_KEY);
    } catch {
      // Ignore storage errors.
    }
    emitUpdate({ ...getClientSnapshot(), currentUser: SEED_USERS[0] });
  };

  const isSlotTaken = (
    doctorId: string,
    appointmentDate: string,
    appointmentTime: string,
    excludeAppointmentId?: string
  ): boolean => {
    const candidateKey = buildSlotKey(
      doctorId,
      appointmentDate,
      appointmentTime
    );
    return snapshot.appointments.some(
      (apt) =>
        apt.appointmentId !== excludeAppointmentId &&
        apt.status !== "CANCELLED" &&
        apt.slotKey === candidateKey
    );
  };

  const createAppointment = (input: AppointmentInput): SaveResult => {
    if (
      input.status !== "CANCELLED" &&
      isSlotTaken(
        input.doctorId,
        input.appointmentDate,
        input.appointmentTime
      )
    ) {
      return {
        ok: false,
        error:
          "Slot conflict (409): This doctor already has an active booking at the selected date and time.",
      };
    }

    const now = new Date().toISOString();
    const appointmentId = `apt_${Date.now().toString(36)}`;
    const newAppointment: Appointment = {
      appointmentId,
      patientId: input.patientId ?? snapshot.currentUser.userId,
      patientName: input.patientName.trim(),
      doctorId: input.doctorId,
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
      slotKey: buildSlotKey(
        input.doctorId,
        input.appointmentDate,
        input.appointmentTime
      ),
      status: input.status,
      idProofKey: input.idProofKey,
      prescriptionKey: input.prescriptionKey,
      createdAt: now,
      updatedAt: now,
    };

    persistAppointments([newAppointment, ...snapshot.appointments]);
    return { ok: true, appointment: newAppointment };
  };

  const updateAppointment = (
    appointmentId: string,
    input: AppointmentInput
  ): SaveResult => {
    const existing = snapshot.appointments.find(
      (apt) => apt.appointmentId === appointmentId
    );
    if (!existing) {
      return { ok: false, error: "Appointment record was not found." };
    }

    if (
      input.status !== "CANCELLED" &&
      isSlotTaken(
        input.doctorId,
        input.appointmentDate,
        input.appointmentTime,
        appointmentId
      )
    ) {
      return {
        ok: false,
        error:
          "Slot conflict (409): Target slot is already reserved by another appointment.",
      };
    }

    const updated: Appointment = {
      ...existing,
      patientName: input.patientName.trim(),
      doctorId: input.doctorId,
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
      slotKey: buildSlotKey(
        input.doctorId,
        input.appointmentDate,
        input.appointmentTime
      ),
      status: input.status,
      idProofKey: input.idProofKey,
      prescriptionKey: input.prescriptionKey,
      updatedAt: new Date().toISOString(),
    };

    persistAppointments(
      snapshot.appointments.map((apt) =>
        apt.appointmentId === appointmentId ? updated : apt
      )
    );
    return { ok: true, appointment: updated };
  };

  const updateAppointmentStatus = (
    appointmentId: string,
    status: AppointmentStatus
  ): SaveResult => {
    const existing = snapshot.appointments.find(
      (apt) => apt.appointmentId === appointmentId
    );
    if (!existing) {
      return { ok: false, error: "Appointment not found." };
    }

    if (
      existing.status === "CANCELLED" &&
      status !== "CANCELLED" &&
      isSlotTaken(
        existing.doctorId,
        existing.appointmentDate,
        existing.appointmentTime,
        appointmentId
      )
    ) {
      return {
        ok: false,
        error:
          "Cannot reactivate: the slot has since been reserved by another patient.",
      };
    }

    const updated: Appointment = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    };
    persistAppointments(
      snapshot.appointments.map((apt) =>
        apt.appointmentId === appointmentId ? updated : apt
      )
    );
    return { ok: true, appointment: updated };
  };

  const getDoctorName = (doctorId: string): string => {
    return (
      SEED_DOCTORS.find((doc) => doc.userId === doctorId)?.name ?? doctorId
    );
  };

  return (
    <MediSlotContext.Provider
      value={{
        currentUser: snapshot.currentUser,
        doctors: SEED_DOCTORS,
        appointments: snapshot.appointments,
        signInDemo,
        switchRolePreview,
        signOut,
        createAppointment,
        updateAppointment,
        updateAppointmentStatus,
        isSlotTaken,
        getDoctorName,
      }}
    >
      {children}
    </MediSlotContext.Provider>
  );
}

export function useMediSlot() {
  const ctx = useContext(MediSlotContext);
  if (!ctx) {
    throw new Error("useMediSlot must be used inside MediSlotProvider");
  }
  return ctx;
}
