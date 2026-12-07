import type {
  APIGatewayRequestAuthorizerEventV2,
  APIGatewaySimpleAuthorizerWithContextResult,
} from "aws-lambda";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "./secrets.js";

type Role = "PATIENT" | "DOCTOR" | "ADMIN";
type AccountStatus = "ACTIVE" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
type Claims = {
  sub: string;
  role: Role;
  name: string;
  accountStatus?: AccountStatus;
};
type AuthorizerContext = {
  sub: string;
  role: string;
  name: string;
  accountStatus: string;
};

const ROLES: readonly Role[] = ["PATIENT", "DOCTOR", "ADMIN"];

export function createAuthorizer(jwtSecret: string) {
  return async (
    event: APIGatewayRequestAuthorizerEventV2
  ): Promise<APIGatewaySimpleAuthorizerWithContextResult<AuthorizerContext>> => {
    const rawHeader =
      event.headers?.authorization ?? event.headers?.Authorization;
    const match = rawHeader?.match(/^Bearer\s+(\S+)$/i);
    const token = match?.[1];

    if (!token) {
      return {
        isAuthorized: false,
        context: { sub: "", role: "", name: "", accountStatus: "" },
      };
    }

    try {
      const decoded = jwt.verify(token, jwtSecret, {
        algorithms: ["HS256"],
      }) as Claims;

      if (!decoded.sub || !ROLES.includes(decoded.role)) {
        return {
          isAuthorized: false,
          context: { sub: "", role: "", name: "", accountStatus: "" },
        };
      }

      if (
        decoded.role === "DOCTOR" &&
        decoded.accountStatus !== "APPROVED"
      ) {
        return {
          isAuthorized: false,
          context: { sub: "", role: "", name: "", accountStatus: "" },
        };
      }

      if (decoded.accountStatus === "REJECTED") {
        return {
          isAuthorized: false,
          context: { sub: "", role: "", name: "", accountStatus: "" },
        };
      }

      return {
        isAuthorized: true,
        context: {
          sub: decoded.sub,
          role: decoded.role,
          name: decoded.name ?? "",
          accountStatus: decoded.accountStatus ?? "ACTIVE",
        },
      };
    } catch {
      return {
        isAuthorized: false,
        context: { sub: "", role: "", name: "", accountStatus: "" },
      };
    }
  };
}

let cachedAuthorizer: ReturnType<typeof createAuthorizer> | null = null;

export const handler = async (
  event: APIGatewayRequestAuthorizerEventV2
): Promise<APIGatewaySimpleAuthorizerWithContextResult<AuthorizerContext>> => {
  if (!cachedAuthorizer) {
    cachedAuthorizer = createAuthorizer(await getJwtSecret());
  }
  return cachedAuthorizer(event);
};
