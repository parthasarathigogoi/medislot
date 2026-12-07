import type {
  APIGatewayRequestAuthorizerEventV2,
  APIGatewaySimpleAuthorizerWithContextResult,
} from "aws-lambda";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "./secrets.js";

type Role = "PATIENT" | "DOCTOR" | "ADMIN";
type Claims = { sub: string; role: Role; name: string };
type AuthorizerContext = { sub: string; role: string; name: string };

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
        context: { sub: "", role: "", name: "" },
      };
    }

    try {
      const decoded = jwt.verify(token, jwtSecret, {
        algorithms: ["HS256"],
      }) as Claims;

      if (!decoded.sub || !ROLES.includes(decoded.role)) {
        return {
          isAuthorized: false,
          context: { sub: "", role: "", name: "" },
        };
      }

      return {
        isAuthorized: true,
        context: {
          sub: decoded.sub,
          role: decoded.role,
          name: decoded.name ?? "",
        },
      };
    } catch {
      return {
        isAuthorized: false,
        context: { sub: "", role: "", name: "" },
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
