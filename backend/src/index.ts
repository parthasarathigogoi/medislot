import { createHash, randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import {
  appointmentDateSchema,
  appointmentTimeSchema,
  canTransition,
  idProofUploadSchema,
  isNotPastDate,
  prescriptionUploadSchema,
  type AppointmentStatus,
} from "./validation.js";
import { getJwtSecret } from "./secrets.js";

export type Role = "PATIENT" | "DOCTOR" | "ADMIN";
export type AccountStatus =
  | "ACTIVE"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";
export type Claims = {
  sub: string;
  role: Role;
  name: string;
  accountStatus?: AccountStatus;
};

export interface AppDeps {
  ddb: Pick<DynamoDBDocumentClient, "send">;
  s3: S3Client;
  presign: typeof getSignedUrl;
  usersTable: string;
  appointmentsTable: string;
  locksTable: string;
  bucket: string;
  jwtSecret: string;
  enableLambdaCors?: boolean;
  allowedOrigin?: string;
  allowedOrigins?: string[];
  now?: () => Date;
}

const roles = ["PATIENT", "DOCTOR", "ADMIN"] as const;

const createSchema = z.object({
  doctorId: z.string().min(1),
  appointmentDate: appointmentDateSchema,
  appointmentTime: appointmentTimeSchema,
  reason: z.string().trim().max(500).optional(),
  idProofKey: z
    .string()
    .max(512)
    .regex(/^id-proofs\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/, "Invalid ID proof key")
    .refine((k) => !k.includes(".."), "Invalid ID proof key")
    .optional(),
});

const updateSchema = z
  .object({
    doctorId: z.string().min(1).optional(),
    appointmentDate: appointmentDateSchema.optional(),
    appointmentTime: appointmentTimeSchema.optional(),
    reason: z.string().trim().max(500).optional(),
    status: z.enum(["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED"]).optional(),
  })
  .refine((x) => Object.keys(x).length > 0, "At least one field is required");

const loginSchema = z.object({
  email: z.string().trim().email().transform((x) => x.toLowerCase()),
  password: z.string().min(8).max(128),
});

const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+?[0-9]{10,15}$/,
    "Enter a valid phone number (10-15 digits)"
  );

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d).+$/,
    "Password must include at least one letter and one number"
  );

const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(80, "Full name is too long"),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .transform((x) => x.toLowerCase()),
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z
      .string()
      .min(1, "Please confirm your password")
      .max(128),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

const registerDoctorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(80, "Full name is too long"),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .transform((x) => x.toLowerCase()),
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z
      .string()
      .min(1, "Please confirm your password")
      .max(128),
    medicalRegistrationNumber: z
      .string()
      .trim()
      .min(4, "Medical registration number must be at least 4 characters")
      .max(60, "Medical registration number is too long")
      .regex(
        /^[A-Za-z0-9/_-]+$/,
        "Medical registration number may only contain letters, numbers, -, _, /"
      ),
    qualification: z
      .string()
      .trim()
      .min(2, "Qualification is required")
      .max(100, "Qualification is too long"),
    specialization: z
      .string()
      .trim()
      .min(2, "Specialization is required")
      .max(100, "Specialization is too long"),
    yearsOfExperience: z
      .number()
      .int("Years of experience must be a whole number")
      .min(0, "Years of experience cannot be negative")
      .max(70, "Years of experience cannot exceed 70"),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

const doctorApprovalSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const createAdminSchema = registerSchema;

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
    readonly publicMessage?: string
  ) {
    super(publicMessage ?? code);
  }
}

function mustEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function slotKey(doctorId: string, day: string, at: string): string {
  return `${doctorId}#${day}#${at}`;
}

function parse<T>(schema: z.ZodType<T>, event: APIGatewayProxyEventV2): T {
  try {
    return schema.parse(JSON.parse(event.body ?? "{}"));
  } catch (e) {
    if (e instanceof z.ZodError) {
      const firstIssue = e.issues[0]?.message ?? "Validation failed";
      throw new HttpError(400, "VALIDATION_ERROR", e.flatten(), firstIssue);
    }
    throw new HttpError(400, "INVALID_JSON");
  }
}

function normalizePath(rawPath: string): string {
  if (!rawPath || rawPath === "/") return "/";
  return rawPath.replace(/\/+$/, "");
}

function canAccess(
  appointment: Record<string, unknown>,
  who: Claims
): boolean {
  if (who.role === "ADMIN") return true;
  if (who.role === "PATIENT") return appointment.patientId === who.sub;
  return appointment.doctorId === who.sub;
}

export function createHandler(deps: AppDeps) {
  const getNow = () => deps.now?.() ?? new Date();
  const configuredOrigins = (
    deps.allowedOrigins ??
    (deps.allowedOrigin ?? "http://localhost:3000").split(",")
  )
    .map((o) => o.trim())
    .filter(Boolean);

  function corsHeaders(requestOrigin?: string): Record<string, string> {
    if (!deps.enableLambdaCors) return {};
    const allowOrigin =
      requestOrigin && configuredOrigins.includes(requestOrigin)
        ? requestOrigin
        : configuredOrigins[0] ?? "http://localhost:3000";
    return {
      "access-control-allow-origin": allowOrigin,
      vary: "Origin",
    };
  }

  function response(
    statusCode: number,
    body: unknown,
    requestOrigin?: string
  ): APIGatewayProxyResultV2 {
    return {
      statusCode,
      headers: {
        "content-type": "application/json",
        ...corsHeaders(requestOrigin),
      },
      body: JSON.stringify(body),
    };
  }

  async function actor(
    event: APIGatewayProxyEventV2,
    allowed?: readonly Role[]
  ): Promise<Claims> {
    const rawHeader =
      event.headers?.authorization ?? event.headers?.Authorization;
    const match = rawHeader?.match(/^Bearer\s+(\S+)$/i);
    const token = match?.[1];
    if (!token) throw new HttpError(401, "AUTHENTICATION_REQUIRED");

    let decoded: Claims;
    try {
      decoded = jwt.verify(token, deps.jwtSecret, {
        algorithms: ["HS256"],
      }) as Claims;
      if (!decoded.sub || !roles.includes(decoded.role)) {
        throw new Error("Invalid claims");
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(401, "INVALID_TOKEN");
    }

    if (
      decoded.role === "DOCTOR" &&
      decoded.accountStatus !== "APPROVED"
    ) {
      throw new HttpError(
        403,
        "DOCTOR_NOT_APPROVED",
        undefined,
        "Doctor account is not approved."
      );
    }

    if (decoded.role === "DOCTOR") {
      const userRes = await deps.ddb.send(
        new GetCommand({
          TableName: deps.usersTable,
          Key: { userId: decoded.sub },
        })
      );
      const userItem = userRes.Item;
      if (
        !userItem ||
        userItem.role !== "DOCTOR" ||
        userItem.accountStatus !== "APPROVED"
      ) {
        throw new HttpError(
          403,
          "DOCTOR_NOT_APPROVED",
          undefined,
          "Doctor account is not approved."
        );
      }
    }

    if (allowed && !allowed.includes(decoded.role)) {
      throw new HttpError(403, "FORBIDDEN");
    }

    return decoded;
  }

  async function getAppointment(id: string): Promise<Record<string, unknown>> {
    const r = await deps.ddb.send(
      new GetCommand({
        TableName: deps.appointmentsTable,
        Key: { appointmentId: id },
      })
    );
    if (!r.Item) throw new HttpError(404, "APPOINTMENT_NOT_FOUND");
    return r.Item;
  }

  async function queryAll(
    input: ConstructorParameters<typeof QueryCommand>[0]
  ): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const r = await deps.ddb.send(
        new QueryCommand({
          ...input,
          ExclusiveStartKey,
        })
      );
      if (r.Items?.length) items.push(...r.Items);
      ExclusiveStartKey = r.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return items;
  }

  function rejectClientSuppliedRole(event: APIGatewayProxyEventV2) {
    let rawBody: Record<string, unknown>;
    try {
      rawBody = JSON.parse(event.body ?? "{}") as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "INVALID_JSON");
    }
    if (
      rawBody &&
      typeof rawBody === "object" &&
      ("role" in rawBody || "accountStatus" in rawBody)
    ) {
      throw new HttpError(
        403,
        "ROLE_NOT_ALLOWED",
        undefined,
        "Role and approval status are assigned by the server and cannot be submitted."
      );
    }
  }

  function userIdFromEmail(email: string): string {
    const emailDigest = createHash("sha256")
      .update(email)
      .digest("hex")
      .slice(0, 24);
    return `usr_${emailDigest}`;
  }

  function sanitizeUser(item: Record<string, unknown>) {
    const { passwordHash: _ph, ...safe } = item;
    return safe;
  }

  async function register(event: APIGatewayProxyEventV2) {
    rejectClientSuppliedRole(event);
    const body = parse(registerSchema, event);

    const existing = await deps.ddb.send(
      new QueryCommand({
        TableName: deps.usersTable,
        IndexName: "email-index",
        KeyConditionExpression: "email = :e",
        ExpressionAttributeValues: { ":e": body.email },
        Limit: 1,
      })
    );
    if ((existing.Items?.length ?? 0) > 0) {
      throw new HttpError(
        409,
        "EMAIL_ALREADY_EXISTS",
        undefined,
        "An account with this email already exists."
      );
    }

    const userId = userIdFromEmail(body.email);
    const passwordHash = await bcrypt.hash(body.password, 12);
    const createdAt = getNow().toISOString();

    try {
      await deps.ddb.send(
        new PutCommand({
          TableName: deps.usersTable,
          Item: {
            userId,
            name: body.name,
            email: body.email,
            phone: body.phone,
            mobile: body.phone,
            passwordHash,
            role: "PATIENT",
            accountStatus: "ACTIVE",
            createdAt,
            updatedAt: createdAt,
          },
          ConditionExpression: "attribute_not_exists(userId)",
        })
      );
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "ConditionalCheckFailedException") {
        throw new HttpError(
          409,
          "EMAIL_ALREADY_EXISTS",
          undefined,
          "An account with this email already exists."
        );
      }
      throw e;
    }

    return response(201, {
      user: {
        userId,
        name: body.name,
        email: body.email,
        phone: body.phone,
        mobile: body.phone,
        role: "PATIENT",
        accountStatus: "ACTIVE",
        createdAt,
      },
      message: "Account created successfully. Please sign in.",
    });
  }

  async function registerDoctor(event: APIGatewayProxyEventV2) {
    rejectClientSuppliedRole(event);
    const body = parse(registerDoctorSchema, event);
    const normalizedMrn = body.medicalRegistrationNumber.trim().toUpperCase();

    const existingEmail = await deps.ddb.send(
      new QueryCommand({
        TableName: deps.usersTable,
        IndexName: "email-index",
        KeyConditionExpression: "email = :e",
        ExpressionAttributeValues: { ":e": body.email },
        Limit: 1,
      })
    );
    if ((existingEmail.Items?.length ?? 0) > 0) {
      throw new HttpError(
        409,
        "EMAIL_ALREADY_EXISTS",
        undefined,
        "An account with this email already exists."
      );
    }

    const existingDoctors = await queryAll({
      TableName: deps.usersTable,
      IndexName: "role-index",
      KeyConditionExpression: "#role = :role",
      ExpressionAttributeNames: { "#role": "role" },
      ExpressionAttributeValues: { ":role": "DOCTOR" },
    });
    if (
      existingDoctors.some(
        (d) =>
          String(d.medicalRegistrationNumber ?? "").trim().toUpperCase() ===
          normalizedMrn
      )
    ) {
      throw new HttpError(
        409,
        "MEDICAL_REGISTRATION_EXISTS",
        undefined,
        "A doctor with this medical registration number is already registered."
      );
    }

    const userId = userIdFromEmail(body.email);
    const mrnLockKey = `MRN#${normalizedMrn}`;
    const passwordHash = await bcrypt.hash(body.password, 12);
    const createdAt = getNow().toISOString();

    try {
      await deps.ddb.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: deps.usersTable,
                Item: {
                  userId,
                  name: body.name,
                  email: body.email,
                  phone: body.phone,
                  mobile: body.phone,
                  passwordHash,
                  role: "DOCTOR",
                  accountStatus: "PENDING_APPROVAL",
                  medicalRegistrationNumber: body.medicalRegistrationNumber,
                  normalizedMedicalRegNumber: normalizedMrn,
                  qualification: body.qualification,
                  specialization: body.specialization,
                  yearsOfExperience: body.yearsOfExperience,
                  createdAt,
                  updatedAt: createdAt,
                },
                ConditionExpression: "attribute_not_exists(userId)",
              },
            },
            {
              Put: {
                TableName: deps.locksTable,
                Item: {
                  slotKey: mrnLockKey,
                  userId,
                  medicalRegistrationNumber: normalizedMrn,
                  createdAt,
                },
                ConditionExpression: "attribute_not_exists(slotKey)",
              },
            },
          ],
        })
      );
    } catch (e: unknown) {
      const errName = (e as { name?: string })?.name;
      if (
        errName === "TransactionCanceledException" ||
        errName === "ConditionalCheckFailedException"
      ) {
        const mrnCheck = await deps.ddb.send(
          new GetCommand({
            TableName: deps.locksTable,
            Key: { slotKey: mrnLockKey },
          })
        );
        if (mrnCheck.Item) {
          throw new HttpError(
            409,
            "MEDICAL_REGISTRATION_EXISTS",
            undefined,
            "A doctor with this medical registration number is already registered."
          );
        }
        throw new HttpError(
          409,
          "EMAIL_ALREADY_EXISTS",
          undefined,
          "An account with this email already exists."
        );
      }
      throw e;
    }

    return response(201, {
      user: {
        userId,
        name: body.name,
        email: body.email,
        phone: body.phone,
        mobile: body.phone,
        role: "DOCTOR",
        accountStatus: "PENDING_APPROVAL",
        medicalRegistrationNumber: body.medicalRegistrationNumber,
        qualification: body.qualification,
        specialization: body.specialization,
        yearsOfExperience: body.yearsOfExperience,
        createdAt,
      },
      message:
        "Doctor registration submitted. Your account is pending administrator approval.",
    });
  }

  async function login(event: APIGatewayProxyEventV2) {
    const body = parse(loginSchema, event);
    const r = await deps.ddb.send(
      new QueryCommand({
        TableName: deps.usersTable,
        IndexName: "email-index",
        KeyConditionExpression: "email = :e",
        ExpressionAttributeValues: { ":e": body.email },
        Limit: 1,
      })
    );
    const user = r.Items?.[0];
    if (
      !user ||
      typeof user.passwordHash !== "string" ||
      !(await bcrypt.compare(body.password, user.passwordHash))
    ) {
      throw new HttpError(
        401,
        "INVALID_CREDENTIALS",
        undefined,
        "Invalid email or password."
      );
    }

    const userRole = String(user.role) as Role;
    const status = String(
      user.accountStatus ??
        (userRole === "DOCTOR" ? "PENDING_APPROVAL" : "ACTIVE")
    ) as AccountStatus;

    if (userRole === "DOCTOR") {
      if (status === "PENDING_APPROVAL") {
        throw new HttpError(
          403,
          "DOCTOR_PENDING_APPROVAL",
          undefined,
          "Your doctor account is pending administrator approval."
        );
      }
      if (status === "REJECTED") {
        throw new HttpError(
          403,
          "DOCTOR_REJECTED",
          undefined,
          "Your doctor registration was rejected. Please contact the clinic administrator."
        );
      }
      if (status !== "APPROVED") {
        throw new HttpError(
          403,
          "DOCTOR_NOT_APPROVED",
          undefined,
          "Doctor account is not approved."
        );
      }
    } else if (status === "REJECTED") {
      throw new HttpError(
        403,
        "ACCOUNT_REJECTED",
        undefined,
        "This account has been deactivated."
      );
    }

    const token = jwt.sign(
      {
        sub: user.userId,
        role: userRole,
        name: user.name,
        accountStatus: status,
      },
      deps.jwtSecret,
      { algorithm: "HS256", expiresIn: 28_800 }
    );
    return response(200, {
      token,
      user: {
        userId: user.userId,
        name: user.name,
        email: user.email,
        role: userRole,
        accountStatus: status,
        ...(user.phone ? { phone: user.phone } : {}),
        ...(user.mobile ? { mobile: user.mobile } : {}),
        ...(user.specialization ? { specialization: user.specialization } : {}),
      },
    });
  }

  async function doctors(event: APIGatewayProxyEventV2) {
    await actor(event);
    const items = await queryAll({
      TableName: deps.usersTable,
      IndexName: "role-index",
      KeyConditionExpression: "#role = :role",
      ExpressionAttributeNames: { "#role": "role" },
      ExpressionAttributeValues: { ":role": "DOCTOR" },
    });
    const approved = items.filter((d) => d.accountStatus === "APPROVED");
    return response(200, {
      items: approved.map(sanitizeUser),
    });
  }

  async function adminListDoctors(event: APIGatewayProxyEventV2) {
    await actor(event, ["ADMIN"]);
    const q = event.queryStringParameters ?? {};
    if (
      q.status &&
      !["PENDING_APPROVAL", "APPROVED", "REJECTED"].includes(q.status)
    ) {
      throw new HttpError(400, "VALIDATION_ERROR", {
        status: ["Invalid doctor status filter"],
      });
    }

    const items = await queryAll({
      TableName: deps.usersTable,
      IndexName: "role-index",
      KeyConditionExpression: "#role = :role",
      ExpressionAttributeNames: { "#role": "role" },
      ExpressionAttributeValues: { ":role": "DOCTOR" },
    });

    const filtered = q.status
      ? items.filter((d) => d.accountStatus === q.status)
      : items;

    return response(200, {
      items: filtered.map(sanitizeUser),
    });
  }

  async function adminUpdateDoctorApproval(
    event: APIGatewayProxyEventV2,
    doctorId: string
  ) {
    const who = await actor(event, ["ADMIN"]);
    const input = parse(doctorApprovalSchema, event);

    const existing = await deps.ddb.send(
      new GetCommand({
        TableName: deps.usersTable,
        Key: { userId: doctorId },
      })
    );
    if (!existing.Item) {
      throw new HttpError(404, "USER_NOT_FOUND", undefined, "Doctor not found.");
    }
    if (existing.Item.role !== "DOCTOR") {
      throw new HttpError(
        400,
        "INVALID_DOCTOR",
        undefined,
        "Target user is not a doctor."
      );
    }

    const now = getNow().toISOString();
    await deps.ddb.send(
      new UpdateCommand({
        TableName: deps.usersTable,
        Key: { userId: doctorId },
        UpdateExpression:
          "SET accountStatus=:s, approvalNotes=:n, reviewedBy=:r, reviewedAt=:t, updatedAt=:t",
        ConditionExpression: "attribute_exists(userId)",
        ExpressionAttributeValues: {
          ":s": input.decision,
          ":n": input.notes ?? null,
          ":r": who.sub,
          ":t": now,
        },
      })
    );

    const updated = {
      ...existing.Item,
      accountStatus: input.decision,
      approvalNotes: input.notes ?? null,
      reviewedBy: who.sub,
      reviewedAt: now,
      updatedAt: now,
    };

    return response(200, {
      user: sanitizeUser(updated),
      message:
        input.decision === "APPROVED"
          ? "Doctor approved."
          : "Doctor application rejected.",
    });
  }

  async function adminCreateUser(event: APIGatewayProxyEventV2) {
    await actor(event, ["ADMIN"]);
    rejectClientSuppliedRole(event);
    const body = parse(createAdminSchema, event);

    const existing = await deps.ddb.send(
      new QueryCommand({
        TableName: deps.usersTable,
        IndexName: "email-index",
        KeyConditionExpression: "email = :e",
        ExpressionAttributeValues: { ":e": body.email },
        Limit: 1,
      })
    );
    if ((existing.Items?.length ?? 0) > 0) {
      throw new HttpError(
        409,
        "EMAIL_ALREADY_EXISTS",
        undefined,
        "An account with this email already exists."
      );
    }

    const userId = userIdFromEmail(body.email);
    const passwordHash = await bcrypt.hash(body.password, 12);
    const createdAt = getNow().toISOString();

    try {
      await deps.ddb.send(
        new PutCommand({
          TableName: deps.usersTable,
          Item: {
            userId,
            name: body.name,
            email: body.email,
            phone: body.phone,
            mobile: body.phone,
            passwordHash,
            role: "ADMIN",
            accountStatus: "ACTIVE",
            createdAt,
            updatedAt: createdAt,
          },
          ConditionExpression: "attribute_not_exists(userId)",
        })
      );
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "ConditionalCheckFailedException") {
        throw new HttpError(
          409,
          "EMAIL_ALREADY_EXISTS",
          undefined,
          "An account with this email already exists."
        );
      }
      throw e;
    }

    return response(201, {
      user: {
        userId,
        name: body.name,
        email: body.email,
        phone: body.phone,
        mobile: body.phone,
        role: "ADMIN",
        accountStatus: "ACTIVE",
        createdAt,
      },
      message: "Administrator account created successfully.",
    });
  }

  async function create(event: APIGatewayProxyEventV2) {
    const who = await actor(event, ["PATIENT"]);
    const input = parse(createSchema, event);
    const nowDate = getNow();
    if (!isNotPastDate(input.appointmentDate, nowDate)) {
      throw new HttpError(400, "VALIDATION_ERROR", {
        appointmentDate: ["Appointment date cannot be in the past"],
      });
    }

    const doctor = await deps.ddb.send(
      new GetCommand({
        TableName: deps.usersTable,
        Key: { userId: input.doctorId },
      })
    );
    if (
      doctor.Item?.role !== "DOCTOR" ||
      doctor.Item?.accountStatus !== "APPROVED"
    ) {
      throw new HttpError(400, "INVALID_DOCTOR");
    }

    const appointmentId = `apt_${randomUUID()}`;
    const now = nowDate.toISOString();
    const key = slotKey(
      input.doctorId,
      input.appointmentDate,
      input.appointmentTime
    );

    await deps.ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: deps.locksTable,
              Item: {
                slotKey: key,
                appointmentId,
                doctorId: input.doctorId,
                patientId: who.sub,
                appointmentDate: input.appointmentDate,
                appointmentTime: input.appointmentTime,
                createdAt: now,
              },
              ConditionExpression: "attribute_not_exists(slotKey)",
            },
          },
          {
            Put: {
              TableName: deps.appointmentsTable,
              Item: {
                appointmentId,
                patientId: who.sub,
                patientName: who.name,
                doctorId: input.doctorId,
                appointmentDate: input.appointmentDate,
                appointmentTime: input.appointmentTime,
                slotKey: key,
                status: "BOOKED",
                reason: input.reason ?? null,
                idProofKey: input.idProofKey ?? null,
                prescriptionKey: null,
                createdAt: now,
                updatedAt: now,
              },
              ConditionExpression: "attribute_not_exists(appointmentId)",
            },
          },
        ],
      })
    );

    return response(201, { appointmentId, status: "BOOKED", slotKey: key });
  }

  async function detail(event: APIGatewayProxyEventV2, id: string) {
    const who = await actor(event);
    const a = await getAppointment(id);
    if (!canAccess(a, who)) throw new HttpError(403, "FORBIDDEN");
    return response(200, a);
  }

  async function search(event: APIGatewayProxyEventV2) {
    const who = await actor(event);
    const q = event.queryStringParameters ?? {};

    if (q.date && !appointmentDateSchema.safeParse(q.date).success) {
      throw new HttpError(400, "VALIDATION_ERROR", {
        date: ["Use a real date in YYYY-MM-DD format"],
      });
    }
    if (
      q.status &&
      !["BOOKED", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(q.status)
    ) {
      throw new HttpError(400, "VALIDATION_ERROR", {
        status: ["Invalid status filter"],
      });
    }

    let IndexName: string;
    let KeyConditionExpression: string;
    const ExpressionAttributeValues: Record<string, string> = {};

    if (who.role === "PATIENT") {
      IndexName = "patient-index";
      KeyConditionExpression = q.date
        ? "patientId = :id AND appointmentDate = :date"
        : "patientId = :id";
      ExpressionAttributeValues[":id"] = who.sub;
      if (q.date) ExpressionAttributeValues[":date"] = q.date;
    } else if (who.role === "DOCTOR") {
      IndexName = "doctor-date-index";
      KeyConditionExpression = q.date
        ? "doctorId = :id AND appointmentDate = :date"
        : "doctorId = :id";
      ExpressionAttributeValues[":id"] = who.sub;
      if (q.date) ExpressionAttributeValues[":date"] = q.date;
    } else if (q.doctorId) {
      IndexName = "doctor-date-index";
      KeyConditionExpression = q.date
        ? "doctorId = :id AND appointmentDate = :date"
        : "doctorId = :id";
      ExpressionAttributeValues[":id"] = q.doctorId;
      if (q.date) ExpressionAttributeValues[":date"] = q.date;
    } else if (q.patientId) {
      IndexName = "patient-index";
      KeyConditionExpression = q.date
        ? "patientId = :id AND appointmentDate = :date"
        : "patientId = :id";
      ExpressionAttributeValues[":id"] = q.patientId;
      if (q.date) ExpressionAttributeValues[":date"] = q.date;
    } else if (q.date) {
      IndexName = "date-index";
      KeyConditionExpression = "appointmentDate = :date";
      ExpressionAttributeValues[":date"] = q.date;
    } else {
      throw new HttpError(400, "DOCTOR_ID_OR_DATE_REQUIRED");
    }

    const rawItems = await queryAll({
      TableName: deps.appointmentsTable,
      IndexName,
      KeyConditionExpression,
      ExpressionAttributeValues,
    });

    const counts = {
      total: rawItems.length,
      BOOKED: rawItems.filter((item) => item.status === "BOOKED").length,
      CONFIRMED: rawItems.filter((item) => item.status === "CONFIRMED").length,
      COMPLETED: rawItems.filter((item) => item.status === "COMPLETED").length,
      CANCELLED: rawItems.filter((item) => item.status === "CANCELLED").length,
    };

    const needle = (q.search ?? q.patientName ?? "").trim().toLowerCase();
    const filtered = rawItems.filter((item) => {
      if (who.role !== "PATIENT" && q.patientId && item.patientId !== q.patientId) {
        return false;
      }
      if (q.status && item.status !== q.status) return false;
      if (q.date && item.appointmentDate !== q.date) return false;
      if (!needle) return true;
      const patientName = String(item.patientName ?? "").toLowerCase();
      const appointmentId = String(item.appointmentId ?? "").toLowerCase();
      const doctorId = String(item.doctorId ?? "").toLowerCase();
      return (
        patientName.includes(needle) ||
        appointmentId.includes(needle) ||
        doctorId.includes(needle)
      );
    });

    const parsedPage = q.page !== undefined ? Number(q.page) : 1;
    const parsedLimit = q.limit !== undefined ? Number(q.limit) : 10;

    if (
      !Number.isInteger(parsedPage) ||
      parsedPage < 1 ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      throw new HttpError(400, "VALIDATION_ERROR", {
        pagination: ["page must be >= 1 and limit must be between 1 and 100"],
      });
    }

    const start = (parsedPage - 1) * parsedLimit;
    const pagedItems = filtered.slice(start, start + parsedLimit);
    return response(200, {
      items: pagedItems,
      total: filtered.length,
      page: parsedPage,
      pageSize: parsedLimit,
      totalPages: filtered.length ? Math.ceil(filtered.length / parsedLimit) : 0,
      counts,
    });
  }

  async function cancel(event: APIGatewayProxyEventV2, id: string) {
    const who = await actor(event);
    const a = await getAppointment(id);
    if (!canAccess(a, who)) throw new HttpError(403, "FORBIDDEN");

    const status = String(a.status) as AppointmentStatus;
    if (!canTransition(status, "CANCELLED")) {
      throw new HttpError(409, "INVALID_STATUS_TRANSITION");
    }

    const now = getNow().toISOString();
    await deps.ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: deps.appointmentsTable,
              Key: { appointmentId: id },
              UpdateExpression: "SET #s=:c, updatedAt=:n",
              ConditionExpression: "#s IN (:b,:f)",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":c": "CANCELLED",
                ":n": now,
                ":b": "BOOKED",
                ":f": "CONFIRMED",
              },
            },
          },
          {
            Delete: {
              TableName: deps.locksTable,
              Key: { slotKey: a.slotKey },
              ConditionExpression: "appointmentId=:id",
              ExpressionAttributeValues: { ":id": id },
            },
          },
        ],
      })
    );
    return response(200, { appointmentId: id, status: "CANCELLED" });
  }

  async function update(event: APIGatewayProxyEventV2, id: string) {
    const who = await actor(event);
    const current = await getAppointment(id);
    if (!canAccess(current, who)) throw new HttpError(403, "FORBIDDEN");

    const input = parse(updateSchema, event);
    const currentStatus = String(current.status) as AppointmentStatus;
    const changedSlot = Boolean(
      input.doctorId || input.appointmentDate || input.appointmentTime
    );

    if (who.role === "PATIENT") {
      if (input.status !== undefined || changedSlot) {
        throw new HttpError(403, "FORBIDDEN");
      }
      if (currentStatus === "COMPLETED" || currentStatus === "CANCELLED") {
        throw new HttpError(409, "INVALID_STATUS_TRANSITION");
      }
    }

    if (input.status) {
      if (!canTransition(currentStatus, input.status)) {
        throw new HttpError(409, "INVALID_STATUS_TRANSITION");
      }
      if (input.status === "CANCELLED") {
        if (changedSlot) {
          throw new HttpError(409, "INVALID_STATUS_TRANSITION");
        }
        return cancel(event, id);
      }
    }

    const now = getNow().toISOString();

    if (changedSlot) {
      if (currentStatus === "COMPLETED" || currentStatus === "CANCELLED") {
        throw new HttpError(409, "INVALID_STATUS_TRANSITION");
      }
      const doc = input.doctorId ?? String(current.doctorId);
      const day = input.appointmentDate ?? String(current.appointmentDate);
      const at = input.appointmentTime ?? String(current.appointmentTime);

      if (!isNotPastDate(day, getNow())) {
        throw new HttpError(400, "VALIDATION_ERROR", {
          appointmentDate: ["Appointment date cannot be in the past"],
        });
      }

      if (input.doctorId && input.doctorId !== current.doctorId) {
        const doctor = await deps.ddb.send(
          new GetCommand({
            TableName: deps.usersTable,
            Key: { userId: doc },
          })
        );
        if (doctor.Item?.role !== "DOCTOR") {
          throw new HttpError(400, "INVALID_DOCTOR");
        }
      }

      const next = slotKey(doc, day, at);
      const nextStatus = input.status ?? currentStatus;
      const updateParts = [
        "doctorId=:d",
        "appointmentDate=:day",
        "appointmentTime=:t",
        "slotKey=:s",
        "updatedAt=:now",
      ];
      const exprValues: Record<string, unknown> = {
        ":d": doc,
        ":day": day,
        ":t": at,
        ":s": next,
        ":now": now,
        ":expected": currentStatus,
      };
      const exprNames: Record<string, string> = { "#status": "status" };

      if (input.status) {
        updateParts.push("#status=:nextStatus");
        exprValues[":nextStatus"] = nextStatus;
      }
      if (input.reason !== undefined) {
        updateParts.push("reason=:reason");
        exprValues[":reason"] = input.reason;
      }

      await deps.ddb.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Delete: {
                TableName: deps.locksTable,
                Key: { slotKey: current.slotKey },
                ConditionExpression: "appointmentId = :id",
                ExpressionAttributeValues: { ":id": id },
              },
            },
            {
              Put: {
                TableName: deps.locksTable,
                Item: {
                  slotKey: next,
                  appointmentId: id,
                  doctorId: doc,
                  patientId: current.patientId,
                  appointmentDate: day,
                  appointmentTime: at,
                  createdAt: now,
                },
                ConditionExpression: "attribute_not_exists(slotKey)",
              },
            },
            {
              Update: {
                TableName: deps.appointmentsTable,
                Key: { appointmentId: id },
                UpdateExpression: `SET ${updateParts.join(", ")}`,
                ConditionExpression: "#status = :expected",
                ExpressionAttributeNames: exprNames,
                ExpressionAttributeValues: exprValues,
              },
            },
          ],
        })
      );
      return response(200, { appointmentId: id, status: nextStatus });
    }

    const sets = ["updatedAt=:now"];
    const values: Record<string, unknown> = { ":now": now };
    if (input.reason !== undefined) {
      sets.push("reason=:reason");
      values[":reason"] = input.reason;
    }

    if (input.status) {
      sets.push("#status=:status");
      values[":status"] = input.status;
      values[":expected"] = currentStatus;
      await deps.ddb.send(
        new UpdateCommand({
          TableName: deps.appointmentsTable,
          Key: { appointmentId: id },
          UpdateExpression: `SET ${sets.join(", ")}`,
          ConditionExpression: "#status = :expected",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: values,
        })
      );
    } else {
      await deps.ddb.send(
        new UpdateCommand({
          TableName: deps.appointmentsTable,
          Key: { appointmentId: id },
          UpdateExpression: `SET ${sets.join(", ")}`,
          ExpressionAttributeValues: values,
        })
      );
    }

    return response(200, {
      appointmentId: id,
      status: input.status ?? currentStatus,
    });
  }

  async function idProofUpload(event: APIGatewayProxyEventV2, id: string) {
    const who = await actor(event, ["PATIENT"]);
    const a = await getAppointment(id);
    if (a.patientId !== who.sub) throw new HttpError(403, "FORBIDDEN");
    if (a.status === "COMPLETED" || a.status === "CANCELLED") {
      throw new HttpError(409, "INVALID_STATUS_TRANSITION");
    }

    const input = parse(idProofUploadSchema, event);
    const key = `id-proofs/${id}/${input.filename}`;
    const uploadUrl = await deps.presign(
      deps.s3,
      new PutObjectCommand({
        Bucket: deps.bucket,
        Key: key,
        ContentType: input.contentType,
        ContentLength: input.size,
      }),
      { expiresIn: 300 }
    );
    await deps.ddb.send(
      new UpdateCommand({
        TableName: deps.appointmentsTable,
        Key: { appointmentId: id },
        UpdateExpression: "SET idProofKey=:k, updatedAt=:n",
        ExpressionAttributeValues: {
          ":k": key,
          ":n": getNow().toISOString(),
        },
      })
    );
    return response(200, { key, uploadUrl, expiresInSeconds: 300 });
  }

  async function prescriptionUpload(event: APIGatewayProxyEventV2, id: string) {
    const who = await actor(event, ["DOCTOR", "ADMIN"]);
    const a = await getAppointment(id);
    if (who.role === "DOCTOR" && a.doctorId !== who.sub) {
      throw new HttpError(403, "FORBIDDEN");
    }
    if (a.status !== "CONFIRMED") {
      throw new HttpError(409, "PRESCRIPTION_REQUIRES_CONFIRMED_APPOINTMENT");
    }

    const input = parse(prescriptionUploadSchema, event);
    const key = `prescriptions/${id}/${input.filename}`;
    const uploadUrl = await deps.presign(
      deps.s3,
      new PutObjectCommand({
        Bucket: deps.bucket,
        Key: key,
        ContentType: input.contentType,
        ContentLength: input.size,
      }),
      { expiresIn: 300 }
    );
    await deps.ddb.send(
      new UpdateCommand({
        TableName: deps.appointmentsTable,
        Key: { appointmentId: id },
        UpdateExpression: "SET prescriptionKey=:k, updatedAt=:n",
        ExpressionAttributeValues: {
          ":k": key,
          ":n": getNow().toISOString(),
        },
      })
    );
    return response(200, { key, uploadUrl, expiresInSeconds: 300 });
  }

  async function documentDownload(
    event: APIGatewayProxyEventV2,
    id: string,
    kind: "id-proof" | "prescription"
  ) {
    const who = await actor(event);
    const a = await getAppointment(id);
    if (!canAccess(a, who)) throw new HttpError(403, "FORBIDDEN");

    const keyField = kind === "id-proof" ? "idProofKey" : "prescriptionKey";
    const key = a[keyField];
    if (typeof key !== "string" || !key) {
      throw new HttpError(404, "DOCUMENT_NOT_FOUND");
    }

    const downloadUrl = await deps.presign(
      deps.s3,
      new GetObjectCommand({
        Bucket: deps.bucket,
        Key: key,
      }),
      { expiresIn: 300 }
    );
    return response(200, { key, downloadUrl, expiresInSeconds: 300 });
  }

  return async (
    event: APIGatewayProxyEventV2
  ): Promise<APIGatewayProxyResultV2> => {
    const requestOrigin =
      event.headers?.origin ?? event.headers?.Origin;
    const withOrigin = (res: APIGatewayProxyResultV2): APIGatewayProxyResultV2 => {
      if (!deps.enableLambdaCors || typeof res === "string") return res;
      return {
        ...res,
        headers: {
          ...res.headers,
          ...corsHeaders(requestOrigin),
        },
      };
    };

    try {
      const method = event.requestContext.http.method.toUpperCase();
      const path = normalizePath(event.rawPath);

      if (method === "POST" && path === "/auth/register") return withOrigin(await register(event));
      if (method === "POST" && path === "/auth/register/doctor") return withOrigin(await registerDoctor(event));
      if (method === "POST" && path === "/auth/login") return withOrigin(await login(event));
      if (method === "GET" && path === "/doctors") return withOrigin(await doctors(event));
      if (method === "GET" && path === "/admin/doctors") return withOrigin(await adminListDoctors(event));
      if (method === "POST" && path === "/admin/users") return withOrigin(await adminCreateUser(event));
      const doctorApprovalMatch = path.match(
        /^\/admin\/doctors\/([^/]+)\/approval$/
      );
      if (doctorApprovalMatch && method === "PATCH") {
        return withOrigin(
          await adminUpdateDoctorApproval(
            event,
            decodeURIComponent(doctorApprovalMatch[1])
          )
        );
      }
      if (method === "POST" && path === "/appointments") {
        return withOrigin(await create(event));
      }
      if (method === "GET" && path === "/appointments") {
        return withOrigin(await search(event));
      }

      const idProofMatch = path.match(
        /^\/appointments\/([^/]+)\/id-proof\/upload-url$/
      );
      if (idProofMatch && method === "POST") {
        return withOrigin(await idProofUpload(event, decodeURIComponent(idProofMatch[1])));
      }

      const rxMatch = path.match(
        /^\/appointments\/([^/]+)\/prescription\/upload-url$/
      );
      if (rxMatch && method === "POST") {
        return withOrigin(await prescriptionUpload(event, decodeURIComponent(rxMatch[1])));
      }

      const idProofDownloadMatch = path.match(
        /^\/appointments\/([^/]+)\/id-proof\/download-url$/
      );
      if (idProofDownloadMatch && method === "GET") {
        return withOrigin(
          await documentDownload(
            event,
            decodeURIComponent(idProofDownloadMatch[1]),
            "id-proof"
          )
        );
      }

      const rxDownloadMatch = path.match(
        /^\/appointments\/([^/]+)\/prescription\/download-url$/
      );
      if (rxDownloadMatch && method === "GET") {
        return withOrigin(
          await documentDownload(
            event,
            decodeURIComponent(rxDownloadMatch[1]),
            "prescription"
          )
        );
      }

      const itemMatch = path.match(/^\/appointments\/([^/]+)$/);
      const id = itemMatch
        ? decodeURIComponent(itemMatch[1])
        : event.pathParameters?.id;

      if (id && method === "GET") return withOrigin(await detail(event, id));
      if (id && method === "PATCH") return withOrigin(await update(event, id));
      if (id && method === "DELETE") return withOrigin(await cancel(event, id));

      return response(404, { error: { code: "NOT_FOUND" } }, requestOrigin);
    } catch (e: unknown) {
      if (e instanceof HttpError) {
        return response(
          e.status,
          {
            error: {
              code: e.code,
              ...(e.publicMessage ? { message: e.publicMessage } : {}),
              ...(e.details !== undefined ? { details: e.details } : {}),
            },
          },
          requestOrigin
        );
      }
      const errName = (e as { name?: string })?.name;
      if (errName === "TransactionCanceledException") {
        return response(
          409,
          { error: { code: "SLOT_NOT_AVAILABLE", message: "Slot Not Available" } },
          requestOrigin
        );
      }
      if (errName === "ConditionalCheckFailedException") {
        return response(
          409,
          { error: { code: "CONCURRENT_UPDATE" } },
          requestOrigin
        );
      }
      console.error(e);
      return response(500, { error: { code: "INTERNAL_ERROR" } }, requestOrigin);
    }
  };
}

let cachedHandler:
  | ((event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>)
  | null = null;

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  if (!cachedHandler) {
    cachedHandler = createHandler({
      ddb: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      s3: new S3Client({}),
      presign: getSignedUrl,
      usersTable: mustEnv("USERS_TABLE"),
      appointmentsTable: mustEnv("APPOINTMENTS_TABLE"),
      locksTable: mustEnv("SLOT_LOCKS_TABLE"),
      bucket: mustEnv("DOCUMENTS_BUCKET"),
      jwtSecret: await getJwtSecret(),
      enableLambdaCors: process.env.ENABLE_LAMBDA_CORS === "true",
      allowedOrigin: process.env.ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGIN ?? "http://localhost:3000",
    });
  }
  return cachedHandler(event);
};
