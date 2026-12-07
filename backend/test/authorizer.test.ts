import type { APIGatewayRequestAuthorizerEventV2 } from "aws-lambda";
import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { createAuthorizer } from "../src/authorizer.js";

const SECRET = "test-authorizer-secret";

function makeAuthEvent(authorization?: string): APIGatewayRequestAuthorizerEventV2 {
  return {
    version: "2.0",
    type: "REQUEST",
    routeArn: "arn:aws:execute-api:ap-south-1:123456789012:o8agjln93b/$default/GET/appointments",
    identitySource: authorization ? [authorization] : [],
    routeKey: "GET /appointments",
    rawPath: "/appointments",
    rawQueryString: "",
    cookies: [],
    headers: authorization ? { authorization } : {},
    requestContext: {
      accountId: "123456789012",
      apiId: "o8agjln93b",
      domainName: "o8agjln93b.execute-api.ap-south-1.amazonaws.com",
      domainPrefix: "o8agjln93b",
      http: {
        method: "GET",
        path: "/appointments",
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: "vitest",
      },
      requestId: "auth-req-1",
      routeKey: "GET /appointments",
      stage: "$default",
      time: "",
      timeEpoch: 0,
    },
  };
}

describe("JWT Lambda authorizer", () => {
  const authorizer = createAuthorizer(SECRET);

  it("authorizes valid HS256 JWT tokens and rejects pending/rejected doctors", async () => {
    const patientToken = jwt.sign(
      { sub: "pat_1", role: "PATIENT", name: "Asha Patel", accountStatus: "ACTIVE" },
      SECRET,
      { algorithm: "HS256", expiresIn: 3600 }
    );
    const res = await authorizer(makeAuthEvent(`Bearer ${patientToken}`));
    expect(res.isAuthorized).toBe(true);
    expect(res.context).toEqual({
      sub: "pat_1",
      role: "PATIENT",
      name: "Asha Patel",
      accountStatus: "ACTIVE",
    });

    const approvedDoc = jwt.sign(
      { sub: "doc_1", role: "DOCTOR", name: "Dr. Rao", accountStatus: "APPROVED" },
      SECRET,
      { algorithm: "HS256", expiresIn: 3600 }
    );
    expect((await authorizer(makeAuthEvent(`Bearer ${approvedDoc}`))).isAuthorized).toBe(true);

    const pendingDoc = jwt.sign(
      { sub: "doc_2", role: "DOCTOR", name: "Dr. Pending", accountStatus: "PENDING_APPROVAL" },
      SECRET,
      { algorithm: "HS256", expiresIn: 3600 }
    );
    expect((await authorizer(makeAuthEvent(`Bearer ${pendingDoc}`))).isAuthorized).toBe(false);

    const rejectedDoc = jwt.sign(
      { sub: "doc_3", role: "DOCTOR", name: "Dr. Rejected", accountStatus: "REJECTED" },
      SECRET,
      { algorithm: "HS256", expiresIn: 3600 }
    );
    expect((await authorizer(makeAuthEvent(`Bearer ${rejectedDoc}`))).isAuthorized).toBe(false);
  });

  it("denies missing, expired, wrong-secret, and invalid-role tokens", async () => {
    expect((await authorizer(makeAuthEvent())).isAuthorized).toBe(false);

    const expired = jwt.sign(
      { sub: "pat_1", role: "PATIENT", exp: Math.floor(Date.now() / 1000) - 10 },
      SECRET
    );
    expect((await authorizer(makeAuthEvent(`Bearer ${expired}`))).isAuthorized).toBe(false);

    const wrongSecret = jwt.sign({ sub: "pat_1", role: "PATIENT" }, "other");
    expect((await authorizer(makeAuthEvent(`Bearer ${wrongSecret}`))).isAuthorized).toBe(false);

    const badRole = jwt.sign({ sub: "pat_1", role: "SUPERUSER" }, SECRET);
    expect((await authorizer(makeAuthEvent(`Bearer ${badRole}`))).isAuthorized).toBe(false);
  });
});
