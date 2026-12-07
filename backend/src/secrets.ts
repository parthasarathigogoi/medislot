import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

const ssm = new SSMClient({});
let cachedJwtSecret: string | null = null;

export async function getJwtSecret(): Promise<string> {
  if (cachedJwtSecret) return cachedJwtSecret;

  if (process.env.JWT_SECRET) {
    cachedJwtSecret = process.env.JWT_SECRET;
    return cachedJwtSecret;
  }

  const paramName = process.env.JWT_SECRET_PARAM;
  if (!paramName) {
    throw new Error(
      "Missing required environment variable: JWT_SECRET or JWT_SECRET_PARAM"
    );
  }

  const res = await ssm.send(
    new GetParameterCommand({
      Name: paramName,
      WithDecryption: true,
    })
  );
  const value = res.Parameter?.Value;
  if (!value) {
    throw new Error(`SSM parameter ${paramName} is empty or missing`);
  }

  cachedJwtSecret = value;
  return cachedJwtSecret;
}
