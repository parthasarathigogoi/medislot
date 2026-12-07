import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { S3Client } from "@aws-sdk/client-s3";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it } from "vitest";
import { createHandler } from "../src/index.js";
import { MAX_ID_PROOF_BYTES } from "../src/validation.js";
import { build200TestAppointments } from "./fixtures/appointments.js";

const JWT_SECRET = "test-only-medislot-secret-do-not-use-in-prod";
const FIXED_NOW = new Date("2026-12-07T08:00:00.000Z");

type RecordMap = Map<string, Record<string, unknown>>;

function createInMemoryDeps() {
  const usersTable: RecordMap = new Map();
  const appointmentsTable: RecordMap = new Map();
  const locksTable: RecordMap = new Map();

  const tables: Record<string, RecordMap> = {
    Users: usersTable,
    Appointments: appointmentsTable,
    SlotLocks: locksTable,
  };

  function keyName(tableName: string): string {
    if (tableName === "Users") return "userId";
    if (tableName === "Appointments") return "appointmentId";
    return "slotKey";
  }

  function applyUpdate(
    item: Record<string, unknown>,
    updateExpr: string,
    names: Record<string, string> | undefined,
    values: Record<string, unknown> | undefined
  ) {
    const body = updateExpr.replace(/^SET\s+/i, "");
    for (const part of body.split(",")) {
      const [rawKey, rawVal] = part.split("=").map((s) => s.trim());
      const resolvedKey = names?.[rawKey] ?? rawKey;
      item[resolvedKey] = values?.[rawVal];
    }
  }

  function checkCondition(
    tableName: string,
    existing: Record<string, unknown> | undefined,
    condition: string | undefined,
    names: Record<string, string> | undefined,
    values: Record<string, unknown> | undefined
  ): boolean {
    if (!condition) return true;
    const pk = keyName(tableName);
    if (condition === `attribute_not_exists(${pk})`) {
      return !existing;
    }
    if (condition === "#s IN (:b,:f)") {
      return (
        existing?.status === values?.[":b"] ||
        existing?.status === values?.[":f"]
      );
    }
    if (condition === "appointmentId = :id" || condition === "appointmentId=:id") {
      return existing?.appointmentId === values?.[":id"];
    }
    if (condition === "#status = :expected") {
      const attr = names?.["#status"] ?? "status";
      return existing?.[attr] === values?.[":expected"];
    }
    return true;
  }

  const ddb = {
    async send(command: { constructor: { name: string }; input: Record<string, unknown> }) {
      const cmdName = command.constructor.name;
      const input = command.input;

      if (cmdName === "GetCommand") {
        const t = tables[String(input.TableName)];
        const pk = keyName(String(input.TableName));
        const keyVal = (input.Key as Record<string, unknown>)[pk];
        const item = t.get(String(keyVal));
        return { Item: item ? { ...item } : undefined };
      }

      if (cmdName === "QueryCommand") {
        const t = tables[String(input.TableName)];
        const index = String(input.IndexName ?? "");
        const expr = String(input.KeyConditionExpression ?? "");
        const vals = (input.ExpressionAttributeValues ?? {}) as Record<string, unknown>;
        const all = Array.from(t.values()).map((x) => ({ ...x }));

        let matched = all;
        if (index === "email-index") {
          matched = all.filter((x) => x.email === vals[":e"]);
        } else if (index === "role-index") {
          matched = all.filter((x) => x.role === vals[":role"]);
        } else if (index === "patient-index") {
          matched = all.filter(
            (x) =>
              x.patientId === vals[":id"] &&
              (!expr.includes(":date") || x.appointmentDate === vals[":date"])
          );
        } else if (index === "doctor-date-index") {
          matched = all.filter(
            (x) =>
              x.doctorId === vals[":id"] &&
              (!expr.includes(":date") || x.appointmentDate === vals[":date"])
          );
        } else if (index === "date-index") {
          matched = all.filter((x) => x.appointmentDate === vals[":date"]);
        }

        if (typeof input.Limit === "number") {
          matched = matched.slice(0, input.Limit);
        }
        return { Items: matched };
      }

      if (cmdName === "PutCommand") {
        const tableName = String(input.TableName);
        const t = tables[tableName];
        const pk = keyName(tableName);
        const item = input.Item as Record<string, unknown>;
        const keyVal = String(item[pk]);
        const existing = t.get(keyVal);
        if (
          !checkCondition(
            tableName,
            existing,
            input.ConditionExpression as string | undefined,
            input.ExpressionAttributeNames as Record<string, string> | undefined,
            input.ExpressionAttributeValues as Record<string, unknown> | undefined
          )
        ) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        t.set(keyVal, { ...item });
        return {};
      }

      if (cmdName === "UpdateCommand") {
        const tableName = String(input.TableName);
        const t = tables[tableName];
        const pk = keyName(tableName);
        const keyVal = String((input.Key as Record<string, unknown>)[pk]);
        const existing = t.get(keyVal);
        if (
          !checkCondition(
            tableName,
            existing,
            input.ConditionExpression as string | undefined,
            input.ExpressionAttributeNames as Record<string, string> | undefined,
            input.ExpressionAttributeValues as Record<string, unknown> | undefined
          )
        ) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        const updated = { ...(existing ?? { [pk]: keyVal }) };
        applyUpdate(
          updated,
          String(input.UpdateExpression),
          input.ExpressionAttributeNames as Record<string, string> | undefined,
          input.ExpressionAttributeValues as Record<string, unknown> | undefined
        );
        t.set(keyVal, updated);
        return {};
      }

      if (cmdName === "TransactWriteCommand") {
        const items = input.TransactItems as Array<Record<string, Record<string, unknown>>>;
        // Validate all conditions first before mutating (atomic simulation).
        for (const op of items) {
          if (op.Put) {
            const tableName = String(op.Put.TableName);
            const t = tables[tableName];
            const pk = keyName(tableName);
            const rec = op.Put.Item as Record<string, unknown>;
            const existing = t.get(String(rec[pk]));
            if (
              !checkCondition(
                tableName,
                existing,
                op.Put.ConditionExpression as string | undefined,
                op.Put.ExpressionAttributeNames as Record<string, string> | undefined,
                op.Put.ExpressionAttributeValues as Record<string, unknown> | undefined
              )
            ) {
              const err = new Error("TransactionCanceledException");
              err.name = "TransactionCanceledException";
              throw err;
            }
          } else if (op.Delete) {
            const tableName = String(op.Delete.TableName);
            const t = tables[tableName];
            const pk = keyName(tableName);
            const keyVal = String((op.Delete.Key as Record<string, unknown>)[pk]);
            const existing = t.get(keyVal);
            if (
              !checkCondition(
                tableName,
                existing,
                op.Delete.ConditionExpression as string | undefined,
                op.Delete.ExpressionAttributeNames as Record<string, string> | undefined,
                op.Delete.ExpressionAttributeValues as Record<string, unknown> | undefined
              )
            ) {
              const err = new Error("TransactionCanceledException");
              err.name = "TransactionCanceledException";
              throw err;
            }
          } else if (op.Update) {
            const tableName = String(op.Update.TableName);
            const t = tables[tableName];
            const pk = keyName(tableName);
            const keyVal = String((op.Update.Key as Record<string, unknown>)[pk]);
            const existing = t.get(keyVal);
            if (
              !checkCondition(
                tableName,
                existing,
                op.Update.ConditionExpression as string | undefined,
                op.Update.ExpressionAttributeNames as Record<string, string> | undefined,
                op.Update.ExpressionAttributeValues as Record<string, unknown> | undefined
              )
            ) {
              const err = new Error("TransactionCanceledException");
              err.name = "TransactionCanceledException";
              throw err;
            }
          }
        }

        // Apply mutations atomically.
        for (const op of items) {
          if (op.Put) {
            const tableName = String(op.Put.TableName);
            const pk = keyName(tableName);
            const rec = { ...(op.Put.Item as Record<string, unknown>) };
            tables[tableName].set(String(rec[pk]), rec);
          } else if (op.Delete) {
            const tableName = String(op.Delete.TableName);
            const pk = keyName(tableName);
            const keyVal = String((op.Delete.Key as Record<string, unknown>)[pk]);
            tables[tableName].delete(keyVal);
          } else if (op.Update) {
            const tableName = String(op.Update.TableName);
            const pk = keyName(tableName);
            const keyVal = String((op.Update.Key as Record<string, unknown>)[pk]);
            const updated = { ...(tables[tableName].get(keyVal) ?? {}) };
            applyUpdate(
              updated,
              String(op.Update.UpdateExpression),
              op.Update.ExpressionAttributeNames as Record<string, string> | undefined,
              op.Update.ExpressionAttributeValues as Record<string, unknown> | undefined
            );
            tables[tableName].set(keyVal, updated);
          }
        }
        return {};
      }

      throw new Error(`Unsupported command: ${cmdName}`);
    },
  };

  return { usersTable, appointmentsTable, locksTable, ddb };
}

function makeEvent(
  method: string,
  rawPath: string,
  options?: {
    body?: unknown;
    token?: string;
    query?: Record<string, string>;
    headers?: Record<string, string>;
  }
): APIGatewayProxyEventV2 {
  return {
    version: "2.0",
    routeKey: "ANY /{proxy+}",
    rawPath,
    rawQueryString: "",
    headers: {
      ...(options?.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...options?.headers,
    },
    queryStringParameters: options?.query,
    requestContext: {
      accountId: "123456789012",
      apiId: "testapi",
      domainName: "test.execute-api.ap-south-1.amazonaws.com",
      domainPrefix: "test",
      http: {
        method,
        path: rawPath,
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "vitest",
      },
      requestId: "req-1",
      routeKey: "ANY /{proxy+}",
      stage: "$default",
      time: "",
      timeEpoch: 0,
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    isBase64Encoded: false,
  };
}

function parseRes(res: unknown) {
  const structured = res as APIGatewayProxyStructuredResultV2;
  return {
    status: structured.statusCode ?? 0,
    body: structured.body ? JSON.parse(structured.body) : null,
  };
}

describe("MediSlot API integration & security suite", () => {
  let store: ReturnType<typeof createInMemoryDeps>;
  let apiHandler: ReturnType<typeof createHandler>;
  let patient1Token: string;
  let patient2Token: string;
  let doctor1Token: string;
  let doctor2Token: string;
  let adminToken: string;

  beforeEach(async () => {
    store = createInMemoryDeps();
    const passwordHash = await bcrypt.hash("StrongPass123!", 4);

    store.usersTable.set("pat_1", {
      userId: "pat_1",
      name: "Asha Patel",
      email: "asha@medislot.in",
      passwordHash,
      role: "PATIENT",
      mobile: "+919800000001",
    });
    store.usersTable.set("pat_2", {
      userId: "pat_2",
      name: "Rohan Verma",
      email: "rohan@medislot.in",
      passwordHash,
      role: "PATIENT",
      mobile: "+919800000002",
    });
    store.usersTable.set("doc_1", {
      userId: "doc_1",
      name: "Dr. Ananya Rao",
      email: "ananya@medislot.in",
      passwordHash,
      role: "DOCTOR",
      mobile: "+919800000003",
    });
    store.usersTable.set("doc_2", {
      userId: "doc_2",
      name: "Dr. Vikram Mehta",
      email: "vikram@medislot.in",
      passwordHash,
      role: "DOCTOR",
      mobile: "+919800000004",
    });
    store.usersTable.set("adm_1", {
      userId: "adm_1",
      name: "Clinic Admin",
      email: "admin@medislot.in",
      passwordHash,
      role: "ADMIN",
      mobile: "+919800000005",
    });

    apiHandler = createHandler({
      ddb: store.ddb as never,
      s3: {} as S3Client,
      presign: (async (
        _client: S3Client,
        command: { input?: { Key?: string } }
      ) => {
        return `https://medislot-private-bucket.s3.ap-south-1.amazonaws.com/${command.input?.Key}?X-Amz-Signature=signed`;
      }) as never,
      usersTable: "Users",
      appointmentsTable: "Appointments",
      locksTable: "SlotLocks",
      bucket: "medislot-private-bucket",
      jwtSecret: JWT_SECRET,
      allowedOrigin: "http://localhost:3000",
      now: () => FIXED_NOW,
    });

    patient1Token = jwt.sign({ sub: "pat_1", role: "PATIENT", name: "Asha Patel" }, JWT_SECRET, { algorithm: "HS256", expiresIn: 3600 });
    patient2Token = jwt.sign({ sub: "pat_2", role: "PATIENT", name: "Rohan Verma" }, JWT_SECRET, { algorithm: "HS256", expiresIn: 3600 });
    doctor1Token = jwt.sign({ sub: "doc_1", role: "DOCTOR", name: "Dr. Ananya Rao" }, JWT_SECRET, { algorithm: "HS256", expiresIn: 3600 });
    doctor2Token = jwt.sign({ sub: "doc_2", role: "DOCTOR", name: "Dr. Vikram Mehta" }, JWT_SECRET, { algorithm: "HS256", expiresIn: 3600 });
    adminToken = jwt.sign({ sub: "adm_1", role: "ADMIN", name: "Clinic Admin" }, JWT_SECRET, { algorithm: "HS256", expiresIn: 3600 });
  });

  describe("1. Authentication & Role-Based Security", () => {
    it("logs in valid users and rejects bad credentials without exposing passwordHash", async () => {
      const okRaw = (await apiHandler(
        makeEvent("POST", "/auth/login", {
          body: { email: "ASHA@medislot.in", password: "StrongPass123!" },
          headers: { origin: "http://localhost:3000" },
        })
      )) as APIGatewayProxyStructuredResultV2;
      expect(okRaw.headers?.["access-control-allow-origin"]).toBeUndefined();

      const ok = parseRes(okRaw);
      expect(ok.status).toBe(200);
      expect(ok.body.token).toBeTruthy();
      expect(ok.body.user.email).toBe("asha@medislot.in");
      expect(ok.body.user.passwordHash).toBeUndefined();

      const bad = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/login", {
            body: { email: "asha@medislot.in", password: "WrongPassword123!" },
          })
        )
      );
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");
    });

    it("rejects missing, malformed, invalid-signature, and expired JWT tokens with 401", async () => {
      const noAuth = parseRes(await apiHandler(makeEvent("GET", "/appointments")));
      expect(noAuth.status).toBe(401);

      const badPrefix = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            headers: { authorization: `Token ${patient1Token}` },
          })
        )
      );
      expect(badPrefix.status).toBe(401);

      const wrongSecret = jwt.sign({ sub: "pat_1", role: "PATIENT", name: "Asha" }, "wrong-secret");
      const badSig = parseRes(
        await apiHandler(makeEvent("GET", "/appointments", { token: wrongSecret }))
      );
      expect(badSig.status).toBe(401);

      const expired = jwt.sign(
        { sub: "pat_1", role: "PATIENT", name: "Asha", exp: Math.floor(Date.now() / 1000) - 60 },
        JWT_SECRET
      );
      const expRes = parseRes(
        await apiHandler(makeEvent("GET", "/appointments", { token: expired }))
      );
      expect(expRes.status).toBe(401);
    });

    it("excludes passwordHash from /doctors directory", async () => {
      const res = parseRes(
        await apiHandler(makeEvent("GET", "/doctors", { token: patient1Token }))
      );
      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0].passwordHash).toBeUndefined();
    });
  });

  describe("2. Appointment Booking & Concurrency", () => {
    it("allows booking an available slot and rejects concurrent duplicate bookings with Slot Not Available", async () => {
      const [r1, r2] = await Promise.all([
        apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: {
              doctorId: "doc_1",
              appointmentDate: "2026-12-10",
              appointmentTime: "10:00",
              reason: "Fever",
            },
          })
        ),
        apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient2Token,
            body: {
              doctorId: "doc_1",
              appointmentDate: "2026-12-10",
              appointmentTime: "10:00",
              reason: "Checkup",
            },
          })
        ),
      ]);

      const parsed = [parseRes(r1), parseRes(r2)];
      const created = parsed.find((p) => p.status === 201);
      const conflict = parsed.find((p) => p.status === 409);

      expect(created?.body.status).toBe("BOOKED");
      expect(conflict?.body.error.code).toBe("SLOT_NOT_AVAILABLE");
      expect(conflict?.body.error.message).toBe("Slot Not Available");
    });

    it("rejects invalid calendar dates, past dates, and invalid times", async () => {
      const badFeb = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-02-30", appointmentTime: "10:00" },
          })
        )
      );
      expect(badFeb.status).toBe(400);

      const pastDate = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-01", appointmentTime: "10:00" },
          })
        )
      );
      expect(pastDate.status).toBe(400);

      const badTime = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "25:99" },
          })
        )
      );
      expect(badTime.status).toBe(400);
    });

    it("prevents a patient from reading, modifying, or cancelling another patient's appointment", async () => {
      const created = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "11:00" },
          })
        )
      );
      const id = created.body.appointmentId;

      const readOther = parseRes(
        await apiHandler(makeEvent("GET", `/appointments/${id}`, { token: patient2Token }))
      );
      expect(readOther.status).toBe(403);

      const patchOther = parseRes(
        await apiHandler(
          makeEvent("PATCH", `/appointments/${id}`, {
            token: patient2Token,
            body: { reason: "Tampered" },
          })
        )
      );
      expect(patchOther.status).toBe(403);

      const deleteOther = parseRes(
        await apiHandler(makeEvent("DELETE", `/appointments/${id}`, { token: patient2Token }))
      );
      expect(deleteOther.status).toBe(403);
    });
  });

  describe("3. Appointment Status Transitions & Rescheduling", () => {
    it("enforces valid transitions (BOOKED->CONFIRMED->COMPLETED, BOOKED/CONFIRMED->CANCELLED) and rejects invalid jumps", async () => {
      const c1 = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "09:00" },
          })
        )
      );
      const aptId = c1.body.appointmentId;

      // Patient cannot confirm their own appointment
      const patConfirm = parseRes(
        await apiHandler(
          makeEvent("PATCH", `/appointments/${aptId}`, {
            token: patient1Token,
            body: { status: "CONFIRMED" },
          })
        )
      );
      expect(patConfirm.status).toBe(403);

      // BOOKED -> COMPLETED is rejected
      const skipConfirm = parseRes(
        await apiHandler(
          makeEvent("PATCH", `/appointments/${aptId}`, {
            token: doctor1Token,
            body: { status: "COMPLETED" },
          })
        )
      );
      expect(skipConfirm.status).toBe(409);
      expect(skipConfirm.body.error.code).toBe("INVALID_STATUS_TRANSITION");

      // BOOKED -> CONFIRMED works
      const confirm = parseRes(
        await apiHandler(
          makeEvent("PATCH", `/appointments/${aptId}`, {
            token: doctor1Token,
            body: { status: "CONFIRMED" },
          })
        )
      );
      expect(confirm.status).toBe(200);

      // CONFIRMED -> COMPLETED works
      const complete = parseRes(
        await apiHandler(
          makeEvent("PATCH", `/appointments/${aptId}`, {
            token: doctor1Token,
            body: { status: "COMPLETED" },
          })
        )
      );
      expect(complete.status).toBe(200);

      // COMPLETED -> CANCELLED is rejected
      const cancelDone = parseRes(
        await apiHandler(makeEvent("DELETE", `/appointments/${aptId}`, { token: adminToken }))
      );
      expect(cancelDone.status).toBe(409);
      expect(cancelDone.body.error.code).toBe("INVALID_STATUS_TRANSITION");
    });

    it("allows BOOKED -> CANCELLED and CONFIRMED -> CANCELLED and releases slot locks", async () => {
      const a1 = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "14:00" },
          })
        )
      );
      const del1 = parseRes(
        await apiHandler(
          makeEvent("DELETE", `/appointments/${a1.body.appointmentId}`, { token: patient1Token })
        )
      );
      expect(del1.status).toBe(200);
      expect(del1.body.status).toBe("CANCELLED");

      // Slot is now free for patient 2
      const a2 = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient2Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "14:00" },
          })
        )
      );
      expect(a2.status).toBe(201);

      // Confirm then cancel
      await apiHandler(
        makeEvent("PATCH", `/appointments/${a2.body.appointmentId}`, {
          token: doctor1Token,
          body: { status: "CONFIRMED" },
        })
      );
      const del2 = parseRes(
        await apiHandler(
          makeEvent("DELETE", `/appointments/${a2.body.appointmentId}`, { token: doctor1Token })
        )
      );
      expect(del2.status).toBe(200);
    });
  });

  describe("4. Private S3 ID Proof & Prescription Upload Validation", () => {
    it("enforces PDF/JPEG <= 2 MB for ID proof and PDF-only after confirmation for prescriptions", async () => {
      const created = parseRes(
        await apiHandler(
          makeEvent("POST", "/appointments", {
            token: patient1Token,
            body: { doctorId: "doc_1", appointmentDate: "2026-12-10", appointmentTime: "15:00" },
          })
        )
      );
      const aptId = created.body.appointmentId;

      // Reject PNG ID proof
      const badType = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/id-proof/upload-url`, {
            token: patient1Token,
            body: { filename: "id.png", contentType: "image/png", size: 1024 },
          })
        )
      );
      expect(badType.status).toBe(400);

      // Reject spoofed .exe filename with PDF MIME type
      const badExt = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/id-proof/upload-url`, {
            token: patient1Token,
            body: { filename: "payload.exe", contentType: "application/pdf", size: 1024 },
          })
        )
      );
      expect(badExt.status).toBe(400);

      // Reject oversized > 2 MB
      const oversized = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/id-proof/upload-url`, {
            token: patient1Token,
            body: {
              filename: "id.pdf",
              contentType: "application/pdf",
              size: MAX_ID_PROOF_BYTES + 1,
            },
          })
        )
      );
      expect(oversized.status).toBe(400);

      // Accept valid JPEG <= 2 MB
      const validJpg = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/id-proof/upload-url`, {
            token: patient1Token,
            body: {
              filename: "aadhaar.jpg",
              contentType: "image/jpeg",
              size: MAX_ID_PROOF_BYTES,
            },
          })
        )
      );
      expect(validJpg.status).toBe(200);
      expect(validJpg.body.key).toBe(`id-proofs/${aptId}/aadhaar.jpg`);

      // Prescription rejected while BOOKED
      const rxEarly = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/prescription/upload-url`, {
            token: doctor1Token,
            body: { filename: "rx.pdf", contentType: "application/pdf", size: 2048 },
          })
        )
      );
      expect(rxEarly.status).toBe(409);

      // Confirm appointment
      await apiHandler(
        makeEvent("PATCH", `/appointments/${aptId}`, {
          token: doctor1Token,
          body: { status: "CONFIRMED" },
        })
      );

      // Patient cannot upload prescription (403)
      const patRx = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/prescription/upload-url`, {
            token: patient1Token,
            body: { filename: "rx.pdf", contentType: "application/pdf", size: 2048 },
          })
        )
      );
      expect(patRx.status).toBe(403);

      // Unassigned doctor cannot upload prescription (403)
      const doc2Rx = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/prescription/upload-url`, {
            token: doctor2Token,
            body: { filename: "rx.pdf", contentType: "application/pdf", size: 2048 },
          })
        )
      );
      expect(doc2Rx.status).toBe(403);

      // Assigned doctor succeeds with PDF
      const doc1Rx = parseRes(
        await apiHandler(
          makeEvent("POST", `/appointments/${aptId}/prescription/upload-url`, {
            token: doctor1Token,
            body: { filename: "rx.pdf", contentType: "application/pdf", size: 2048 },
          })
        )
      );
      expect(doc1Rx.status).toBe(200);
      expect(doc1Rx.body.key).toBe(`prescriptions/${aptId}/rx.pdf`);

      // Private download URL allowed for owner patient, blocked for other patient
      const dlOk = parseRes(
        await apiHandler(
          makeEvent("GET", `/appointments/${aptId}/prescription/download-url`, {
            token: patient1Token,
          })
        )
      );
      expect(dlOk.status).toBe(200);

      const dlForbidden = parseRes(
        await apiHandler(
          makeEvent("GET", `/appointments/${aptId}/prescription/download-url`, {
            token: patient2Token,
          })
        )
      );
      expect(dlForbidden.status).toBe(403);
    });
  });

  describe("5. Search & Pagination across 200 Records (10 per page)", () => {
    beforeEach(() => {
      for (const rec of build200TestAppointments("doc_1", "pat")) {
        store.appointmentsTable.set(rec.appointmentId, { ...rec });
      }
    });

    it("defaults page size to 10 across 200 records and combines search/status/date/patient filters", async () => {
      const defaultPage = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: doctor1Token,
          })
        )
      );
      expect(defaultPage.status).toBe(200);
      expect(defaultPage.body.page).toBe(1);
      expect(defaultPage.body.pageSize).toBe(10);
      expect(defaultPage.body.total).toBe(200);
      expect(defaultPage.body.totalPages).toBe(20);
      expect(defaultPage.body.counts.total).toBe(200);
      expect(defaultPage.body.items).toHaveLength(10);
      expect(defaultPage.body.items[0].appointmentId).toBe("apt_test_001");

      const page2 = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: doctor1Token,
            query: { page: "2", limit: "10" },
          })
        )
      );
      expect(page2.status).toBe(200);
      expect(page2.body.items).toHaveLength(10);
      expect(page2.body.items[0].appointmentId).toBe("apt_test_011");

      // Search by patient name + status + date + pagination together
      const combo = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: adminToken,
            query: {
              doctorId: "doc_1",
              date: "2026-12-20",
              status: "BOOKED",
              search: "Asha",
              page: "1",
              limit: "10",
            },
          })
        )
      );
      expect(combo.status).toBe(200);
      expect(combo.body.total).toBe(1);
      expect(combo.body.items[0].patientName).toBe("Asha Patel");

      // Admin patientId filter
      const adminByPatient = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: adminToken,
            query: { patientId: "pat_1", page: "1", limit: "10" },
          })
        )
      );
      expect(adminByPatient.status).toBe(200);
      expect(adminByPatient.body.total).toBe(10);
      expect(
        adminByPatient.body.items.every(
          (a: { patientId: string }) => a.patientId === "pat_1"
        )
      ).toBe(true);

      // Empty search result
      const empty = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: doctor1Token,
            query: { search: "NoSuchPatient999", page: "1", limit: "10" },
          })
        )
      );
      expect(empty.status).toBe(200);
      expect(empty.body.total).toBe(0);
      expect(empty.body.items).toHaveLength(0);
    });

    it("scopes patient list queries to only that patient even when query params attempt to target another patient", async () => {
      const p1List = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", {
            token: patient1Token,
            query: { patientId: "pat_2", doctorId: "doc_1" },
          })
        )
      );
      expect(p1List.status).toBe(200);
      expect(p1List.body.items.every((a: { patientId: string }) => a.patientId === "pat_1")).toBe(true);
      expect(p1List.body.total).toBe(10);
    });
  });

  describe("6. Patient Registration & Security", () => {
    it("registers a new PATIENT account with normalized email and BCrypt hash, then logs in", async () => {
      const reg = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "  Meera Nair  ",
              email: "  Meera.Nair@MediSlot.in ",
              password: "PatientPass123",
              confirmPassword: "PatientPass123",
            },
          })
        )
      );

      expect(reg.status).toBe(201);
      expect(reg.body.user.name).toBe("Meera Nair");
      expect(reg.body.user.email).toBe("meera.nair@medislot.in");
      expect(reg.body.user.role).toBe("PATIENT");
      expect(reg.body.user.passwordHash).toBeUndefined();

      // Stored password must be BCrypt-hashed, not plaintext.
      const stored = store.usersTable.get(reg.body.user.userId);
      expect(stored).toBeDefined();
      expect(typeof stored?.passwordHash).toBe("string");
      expect(stored?.passwordHash).not.toBe("PatientPass123");
      expect(String(stored?.passwordHash)).toMatch(/^\$2[aby]\$/);
      expect(
        await bcrypt.compare("PatientPass123", String(stored?.passwordHash))
      ).toBe(true);

      // Login using the newly registered account.
      const loginRes = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/login", {
            body: {
              email: "meera.nair@medislot.in",
              password: "PatientPass123",
            },
          })
        )
      );
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toBeTruthy();
      expect(loginRes.body.user.role).toBe("PATIENT");

      // Newly issued JWT works against protected endpoints.
      const apptsRes = parseRes(
        await apiHandler(
          makeEvent("GET", "/appointments", { token: loginRes.body.token })
        )
      );
      expect(apptsRes.status).toBe(200);
    });

    it("rejects duplicate emails sequentially and concurrently without overwriting existing users", async () => {
      // Existing seeded email (asha@medislot.in) cannot be registered again.
      const dupSeeded = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Duplicate Asha",
              email: "ASHA@medislot.in",
              password: "PatientPass123",
              confirmPassword: "PatientPass123",
            },
          })
        )
      );
      expect(dupSeeded.status).toBe(409);
      expect(dupSeeded.body.error.code).toBe("EMAIL_ALREADY_EXISTS");

      // Concurrent registration race on the exact same email: at most one succeeds.
      const [c1, c2] = await Promise.all([
        apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Concurrent One",
              email: "race.patient@medislot.in",
              password: "PatientPass123",
              confirmPassword: "PatientPass123",
            },
          })
        ),
        apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Concurrent Two",
              email: "race.patient@medislot.in",
              password: "PatientPass123",
              confirmPassword: "PatientPass123",
            },
          })
        ),
      ]);

      const statuses = [parseRes(c1).status, parseRes(c2).status].sort();
      expect(statuses).toEqual([201, 409]);
    });

    it("rejects invalid email, weak passwords, missing fields, and mismatched confirmPassword", async () => {
      const badEmail = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Valid Name",
              email: "not-an-email",
              password: "PatientPass123",
              confirmPassword: "PatientPass123",
            },
          })
        )
      );
      expect(badEmail.status).toBe(400);

      const weakShort = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Valid Name",
              email: "weak1@medislot.in",
              password: "Pass1",
              confirmPassword: "Pass1",
            },
          })
        )
      );
      expect(weakShort.status).toBe(400);

      const weakNoNumber = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Valid Name",
              email: "weak2@medislot.in",
              password: "OnlyLettersPassword",
              confirmPassword: "OnlyLettersPassword",
            },
          })
        )
      );
      expect(weakNoNumber.status).toBe(400);

      const mismatch = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: {
              name: "Valid Name",
              email: "mismatch@medislot.in",
              password: "PatientPass123",
              confirmPassword: "DifferentPass123",
            },
          })
        )
      );
      expect(mismatch.status).toBe(400);

      const missing = parseRes(
        await apiHandler(
          makeEvent("POST", "/auth/register", {
            body: { email: "missing@medislot.in" },
          })
        )
      );
      expect(missing.status).toBe(400);
    });

    it("blocks role escalation attempts (ADMIN / DOCTOR / PATIENT supplied by client)", async () => {
      for (const attemptedRole of ["ADMIN", "DOCTOR", "PATIENT"]) {
        const res = parseRes(
          await apiHandler(
            makeEvent("POST", "/auth/register", {
              body: {
                name: "Escalation Attempt",
                email: `esc_${attemptedRole.toLowerCase()}@medislot.in`,
                password: "PatientPass123",
                confirmPassword: "PatientPass123",
                role: attemptedRole,
              },
            })
          )
        );
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("ROLE_NOT_ALLOWED");
      }
    });
  });
});
