# MediSlot Backend (Hour 2)

This directory contains the **Hour 2** serverless backend implementation:

- **Compute:** AWS Lambda (Node.js / TypeScript)
- **API:** Amazon API Gateway (HTTP / REST API)
- **Database:** Amazon DynamoDB (`MediSlot_Users`, `MediSlot_Appointments`, `MediSlot_SlotLocks`)
- **Storage:** Amazon S3 (Presigned URLs for ID proofs and prescriptions)
- **AWS Region:** `ap-south-1`
- **AWS CLI Profile:** `medislot`

`template.yaml` creates the API Gateway HTTP API, Lambda, three DynamoDB tables, and a private encrypted S3 bucket. `src/index.ts` contains the Lambda handler and authorization checks. The service is intentionally not deployed by this repository.

Run from this directory:

```bash
npm install
npm run typecheck
npm test
npm run build
```

See [API_DOCUMENTATION.md](../API_DOCUMENTATION.md) for endpoint contracts and secure deployment instructions, and [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) for the transaction model.
