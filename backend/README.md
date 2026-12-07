# MediSlot Backend (Planned – Hour 2)

This directory is reserved for the **Hour 2** serverless backend implementation:

- **Compute:** AWS Lambda (Node.js / TypeScript)
- **API:** Amazon API Gateway (HTTP / REST API)
- **Database:** Amazon DynamoDB (`MediSlot_Users`, `MediSlot_Appointments`, `MediSlot_SlotLocks`)
- **Storage:** Amazon S3 (Presigned URLs for ID proofs and prescriptions)
- **AWS Region:** `ap-south-1`
- **AWS CLI Profile:** `medislot`

Per Hour 1 scope, no AWS resources or Lambda handlers are implemented yet. See [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) for the complete schema and transaction design.
