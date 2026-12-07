#!/usr/bin/env node
/**
 * Interactive local script to seed the initial ADMIN user into MediSlot UsersTable.
 * - Uses AWS profile "medislot" and region "ap-south-1" by default.
 * - Prompts for password without echoing plaintext characters.
 * - Hashes password with bcryptjs (12 rounds), matching backend login verification.
 * - Prevents duplicate emails and never overwrites existing users.
 */

import { createHash } from "node:crypto";
import readline from "node:readline";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import bcrypt from "bcryptjs";
import { z } from "zod";

const TABLE_NAME =
  process.env.USERS_TABLE || "medislot-prod-UsersTable-12DOOA1M9W2TF";
const AWS_REGION = process.env.AWS_REGION || "ap-south-1";
const AWS_PROFILE = process.env.AWS_PROFILE || "medislot";

process.env.AWS_PROFILE = AWS_PROFILE;
process.env.AWS_REGION = AWS_REGION;
process.env.AWS_SDK_LOAD_CONFIG = "1";

const inputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Admin name must be at least 2 characters")
    .max(80, "Admin name is too long"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Phone must be 10-15 digits (optional +)"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters")
    .regex(
      /^(?=.*[A-Za-z])(?=.*\d).+$/,
      "Password must include at least one letter and one number"
    ),
});

function promptText(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptHidden(question) {
  if (!process.stdin.isTTY) {
    return Promise.reject(
      new Error("Password prompt requires an interactive TTY terminal.")
    );
  }

  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          cleanup();
          process.stdout.write("\n");
          reject(new Error("Cancelled by user."));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  console.log("MediSlot Initial Admin Seeder");
  console.log(`Target Table : ${TABLE_NAME}`);
  console.log(`AWS Profile  : ${AWS_PROFILE}`);
  console.log(`AWS Region   : ${AWS_REGION}\n`);

  const rawName = await promptText("Admin Full Name: ");
  const rawEmail = await promptText("Admin Email: ");
  const rawPhone = await promptText("Admin Phone (10-15 digits): ");
  const password = await promptHidden("Password (min 8 chars, letter+number, hidden): ");
  const confirmPassword = await promptHidden("Confirm Password (hidden): ");

  if (password !== confirmPassword) {
    console.error("Error: Passwords do not match.");
    process.exit(1);
  }

  const parsed = inputSchema.safeParse({
    name: rawName,
    email: rawEmail,
    phone: rawPhone,
    password,
  });

  if (!parsed.success) {
    console.error(
      `Validation failed: ${parsed.error.issues[0]?.message ?? "Invalid input"}`
    );
    process.exit(1);
  }

  const { name, email, phone } = parsed.data;
  const ddb = DynamoDBDocumentClient.from(
    new DynamoDBClient({ region: AWS_REGION })
  );

  const existing = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: "email-index",
      KeyConditionExpression: "email = :e",
      ExpressionAttributeValues: { ":e": email },
      Limit: 1,
    })
  );

  if ((existing.Items?.length ?? 0) > 0) {
    console.error(
      `Aborted: An account with email "${email}" already exists. Existing users were not modified.`
    );
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  // A normalized email maps to one stable ID, so concurrent attempts with the
  // same email cannot create duplicate admins despite the GSI lookup race.
  const userId = `usr_adm_${createHash("sha256")
    .update(email)
    .digest("hex")
    .slice(0, 24)}`;
  const createdAt = new Date().toISOString();

  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        userId,
        name,
        email,
        phone,
        mobile: phone,
        passwordHash,
        role: "ADMIN",
        accountStatus: "ACTIVE",
        createdAt,
        updatedAt: createdAt,
      },
      ConditionExpression: "attribute_not_exists(userId)",
    })
  );

  console.log("\nAdmin user created successfully:");
  console.log(`  userId        : ${userId}`);
  console.log(`  name          : ${name}`);
  console.log(`  email         : ${email}`);
  console.log(`  role          : ADMIN`);
  console.log(`  accountStatus : ACTIVE`);
  console.log(`  createdAt     : ${createdAt}`);
}

main().catch((err) => {
  console.error(`Seed failed: ${err?.message ?? err}`);
  process.exit(1);
});
