# MediSlot – Mini Doctor Appointment System

A serverless, full-stack web application designed to simplify doctor appointment booking and management. MediSlot provides separate portals for patients, doctors, and administrators, with secure authentication, doctor approval, appointment management, and document storage.

<p align="center">
  <strong>Live Demo:</strong>
  <a href="https://deuzpl988potr.cloudfront.net">MediSlot Web Application</a>
</p>

---

## About the Project

MediSlot is a web-based doctor appointment management system developed to make the appointment process easier and more efficient.

Patients can register, browse doctors, and book appointments. Doctors can register with their professional details and access their dashboard after administrator approval. Administrators can manage users and approve or reject doctor registrations.

The project uses AWS serverless services for backend processing, database management, document storage, and application hosting.

## Key Features

### Patient Portal
- Patient registration and secure login.
- View available doctors.
- Book doctor appointments.
- View and manage appointments.
- Cancel eligible appointments.
- Upload identity proof.
- Download available prescriptions.
- Search, filter, and paginate records.

### Doctor Portal
- Doctor self-registration.
- Medical registration number and qualification details.
- Specialization and experience information.
- Account approval before dashboard access.
- View and manage appointments.
- Confirm or complete appointments.
- Upload prescriptions for confirmed appointments.

### Admin Portal
- Secure administrator access.
- View registered doctors.
- Review pending doctor applications.
- Approve or reject doctor registrations.
- Manage user accounts.

### Appointment Management
- Appointment status tracking.
- Booking and cancellation.
- Conditional slot locking.
- Protection against duplicate bookings.
- Backend validation of appointment status transitions.

### Document Management
- Patient ID proof upload.
- Doctor prescription upload.
- Private Amazon S3 storage.
- Temporary presigned upload and download URLs.
- ID proof restriction: PDF/JPG, maximum 2 MB.

---

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | Next.js, React |
| Programming Language | TypeScript, JavaScript |
| Backend | Node.js |
| Serverless Compute | AWS Lambda |
| API Management | Amazon API Gateway |
| Database | Amazon DynamoDB |
| File Storage | Amazon S3 |
| Frontend Delivery | Amazon CloudFront |
| Authentication | JWT |
| Secret Management | AWS SSM Parameter Store |
| Access Management | AWS IAM |
| Monitoring | Amazon CloudWatch |
| Infrastructure | AWS SAM |

## System Architecture

```mermaid
flowchart TD
    A[Patient / Doctor / Admin] --> B[Next.js + React Frontend]
    B --> C[Amazon API Gateway]
    C --> D[AWS Lambda Backend]
    D --> E[Amazon DynamoDB]
    D --> F[Amazon S3]
    G[Amazon CloudFront] --> B
    H[AWS SSM Parameter Store] --> D
```

### How It Works

1. Users access the application through the browser.
2. CloudFront delivers the static frontend hosted on Amazon S3.
3. The frontend sends HTTP requests to API Gateway.
4. API Gateway routes requests to the configured Lambda integrations.
5. Lambda validates requests and executes application logic.
6. DynamoDB stores application records.
7. S3 stores uploaded documents.
8. The backend returns JSON responses to the frontend.

---

## Application Workflow

### 1. Patient Registration and Login

```mermaid
flowchart TD
    A[Patient Registration] --> B[Validate User Details]
    B --> C{Valid Information?}
    C -->|No| D[Return Validation Error]
    C -->|Yes| E[Hash Password]
    E --> F[Save User in DynamoDB]
    F --> G[Patient Login]
    G --> H[Verify Credentials]
    H --> I[Generate JWT]
    I --> J[Patient Dashboard]
```

### 2. Doctor Approval

```mermaid
flowchart TD
    A[Doctor Registers] --> B[Submit Medical Details]
    B --> C[Create Pending Account]
    C --> D[Admin Reviews Application]
    D --> E{Admin Decision}
    E -->|Approve| F[APPROVED]
    E -->|Reject| G[REJECTED]
    F --> H[Doctor Dashboard Access]
    G --> I[Access Restricted]
```

### 3. Appointment Booking

```mermaid
flowchart TD
    A[Patient Selects Doctor and Slot] --> B[Send Booking Request]
    B --> C[Validate Request]
    C --> D[Acquire Slot Lock]
    D --> E{Lock Acquired?}
    E -->|No| F[Slot Not Available]
    E -->|Yes| G[Create Appointment]
    G --> H[Booking Confirmation]
```

---

## Appointment Status Lifecycle

```mermaid
stateDiagram-v2
    [*] --> BOOKED
    BOOKED --> CONFIRMED
    BOOKED --> CANCELLED
    CONFIRMED --> COMPLETED
    CONFIRMED --> CANCELLED
    COMPLETED --> [*]
    CANCELLED --> [*]
```

The backend validates status transitions to prevent invalid appointment updates.

---

## Database Structure

MediSlot uses Amazon DynamoDB.

### Users Table

Stores:
- User ID
- Name
- Email
- Phone number
- Password hash
- Role
- Account status
- Doctor professional details, where applicable

### Appointments Table

Stores:
- Appointment ID
- Patient ID
- Doctor ID
- Appointment date
- Appointment time
- Appointment status
- Associated document information, where applicable

### Slot Locks Table

Stores slot-lock information used to prevent duplicate appointment bookings.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | Patient registration |
| POST | `/auth/register/doctor` | Doctor registration |
| POST | `/auth/login` | User login |
| POST | `/admin/users` | Administrative user creation |
| GET | `/admin/doctors` | View doctor applications |
| PATCH | `/admin/doctors/{id}/approval` | Approve or reject doctor |
| GET | `/doctors` | Get doctors |
| POST | `/appointments` | Create appointment |
| GET | `/appointments` | Get appointments |
| GET | `/appointments/{id}` | Get appointment details |
| PATCH | `/appointments/{id}` | Update appointment |
| DELETE | `/appointments/{id}` | Cancel or delete eligible appointment |
| POST | `/appointments/{id}/id-proof/upload-url` | Generate ID proof upload URL |
| GET | `/appointments/{id}/id-proof/download-url` | Generate ID proof download URL |
| POST | `/appointments/{id}/prescription/upload-url` | Generate prescription upload URL |
| GET | `/appointments/{id}/prescription/download-url` | Generate prescription download URL |

Protected endpoints require the appropriate authentication and authorization.

---

## Security Features

- Password hashing.
- JWT-based authentication.
- Role-based access control.
- Separate permissions for patients, doctors, and administrators.
- Doctor approval before protected doctor access.
- Backend request validation.
- DynamoDB conditional operations for slot locking.
- Private S3 document storage.
- Temporary presigned URLs.
- JWT secret stored using AWS SSM Parameter Store.
- IAM permissions for AWS resource access.
- CORS configuration for authorized frontend origins.

---

## Project Structure

The project is organized into frontend and backend sections.

```text
MediSlot/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── public/
│   ├── tests/
│   ├── package.json
│   └── ...
│
├── backend/
│   ├── src/
│   ├── tests/
│   ├── template.yaml
│   ├── package.json
│   └── ...
│
├── README.md
├── MISTAKES.md
└── ...
```

*Note: The structure above is a general overview. Adjust it to match the actual folders and files in your repository.*

---

## Local Development Setup

### Prerequisites

Install the following tools:

- Node.js
- npm
- AWS CLI
- AWS SAM CLI
- An AWS account with the required permissions

### 1. Clone the Repository

```bash
git clone https://github.com/parthasarathigogoi/MediSlot.git
cd MediSlot
```

Replace the repository URL if your actual repository has a different name or URL.

### 2. Install Frontend Dependencies

```bash
cd frontend
npm install
```

### 3. Configure Environment Variables

Create a local environment file using the variable names expected by your frontend code.

Example:

```env
NEXT_PUBLIC_API_URL=YOUR_API_GATEWAY_URL
```

Do not commit real secrets, passwords, JWT signing keys, or AWS credentials.

### 4. Start the Frontend

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### 5. Install Backend Dependencies

Open another terminal:

```bash
cd backend
npm install
```

Configure the AWS profile and environment variables required by the backend.

### 6. Backend Validation and Build

```bash
npm run typecheck
npm test
sam validate
sam build
```

The exact commands depend on the available scripts in the project's package files.

---

## Deployment

MediSlot uses AWS serverless infrastructure.

The deployment components include:

- Amazon S3 for static frontend hosting.
- Amazon CloudFront for frontend delivery.
- Amazon API Gateway for HTTP API access.
- AWS Lambda for backend execution.
- Amazon DynamoDB for application data.
- Amazon S3 for document storage.

The frontend is built as a static export and uploaded to the configured frontend S3 bucket. CloudFront distributes the updated frontend content.

The backend is deployed using AWS SAM and CloudFormation.

Deployment requires appropriate AWS permissions and correctly configured environment parameters.

---

## Testing

The project includes automated tests and development validation.

The recorded development verification included:

| Test Area | Result |
|---|---|
| Backend automated tests | 26/26 passed |
| Frontend automated tests | 8/8 passed |
| Backend type checking | Passed |
| Frontend type checking | Passed |
| Frontend linting | Passed |
| Frontend production build | Passed |
| AWS SAM validation | Passed |
| AWS SAM build | Passed |

These are development test results. Live production workflows should be tested separately after deployment.

---

## Future Enhancements

- Online payment integration.
- Email and SMS notifications.
- Doctor availability calendar.
- Patient feedback and rating system.
- Video consultation.
- Medical history management.
- AI-based doctor recommendations.
- Advanced analytics dashboard.
- Mobile application.

---

## Challenges and Solutions

| Challenge | Solution |
|---|---|
| Preventing duplicate bookings | DynamoDB conditional operations and slot locking |
| Protecting doctor access | Admin approval workflow |
| Securing user accounts | Password hashing and JWT authentication |
| Restricting user permissions | Backend role-based authorization |
| Secure document access | Private S3 storage and presigned URLs |
| Managing cloud infrastructure | AWS serverless services and AWS SAM |

---

## Learning Outcomes

While developing MediSlot, I gained practical experience in:

- Full-stack web application development.
- React and Next.js.
- Backend API development.
- AWS Lambda and API Gateway.
- DynamoDB database management.
- Amazon S3 document storage.
- JWT authentication.
- Role-based authorization.
- Serverless architecture.
- Cloud deployment and debugging.
- Automated testing.

---

## Developer

**Partha Sarathi Gogoi**  
B.Tech Computer Science and Engineering  
Assam Down Town University

GitHub: [parthasarathigogoi](https://github.com/parthasarathigogoi)

---

## License

This project is developed for educational and demonstration purposes.

---

**MediSlot – Making Doctor Appointment Management Simpler.**
