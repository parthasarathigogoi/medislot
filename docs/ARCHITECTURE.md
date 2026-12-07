# MediSlot Architecture Overview

## Hour 1 Deliverables
- **DynamoDB Schema & Concurrency Design:** [../DATABASE_DESIGN.md](../DATABASE_DESIGN.md)
- **UI Wireframes & Role Views:** [../UI_SKETCH.md](../UI_SKETCH.md)
- **Frontend Application (`frontend/`):** Next.js App Router + TypeScript + Tailwind CSS configured for static export (`output: "export"`).

## Planned Cloud Topology (Hour 2+)

```text
Browser (Static Next.js Export)
  ├── CloudFront + S3 (ap-south-1)
  ├── API Gateway -> AWS Lambda -> DynamoDB (Users, Appointments, SlotLocks)
  └── S3 Presigned PUT/GET -> Private Document Bucket (ID Proofs & Prescriptions)
```

## Key Design Constraints
- Region: `ap-south-1`
- AWS CLI Profile: `medislot`
- No Docker, no EC2, no Vercel
