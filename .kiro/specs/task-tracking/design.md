# Design Document: Task Tracking Web Application

## Overview

The task tracking web application will be built using a modern, fully open source technology stack. The system follows a client-server architecture with a React frontend communicating with a Node.js/Express backend, backed by a PostgreSQL database. This design ensures scalability, maintainability, and leverages proven open source technologies.

## Architecture

### Technology Stack

**Frontend:**
- **React 18** - Component-based UI library for building interactive user interfaces
- **TypeScript** - Type-safe JavaScript for better development experience and code quality
- **Vite** - Fast build tool and development server
- **Tailwind CSS** - Utility-first CSS framework for rapid UI development
- **React Hook Form** - Performant forms library with minimal re-renders
- **React Query (TanStack Query)** - Data fetching and caching library

**Backend:**
- **Node.js** - JavaScript runtime for server-side development
- **Express.js** - Minimalist web framework for building REST APIs
- **TypeScript** - Type safety for backend development
- **Prisma** - Modern ORM for database operations and migrations
- **Zod** - Schema validation library for request/response validation

**Database:**
- **PostgreSQL** - Robust, open source relational database
- **Full-text search** capabilities using PostgreSQL's built-in search features

**Development & Testing:**
- **Jest** - JavaScript testing framework
- **Vitest** - Fast unit test runner (Vite-native)
- **React Testing Library** - Testing utilities for React components
- **Supertest** - HTTP assertion library for API testing
- **fast-check** - Property-based testing library for JavaScript/TypeScript

### System Architecture

```mermaid
graph TB
    subgraph "Frontend (React)"
        A[React Components]
        B[React Query Cache]
        C[Form Management]
    end
    
    subgraph "Backend (Node.js/Express)"
        D[Express Router]
        E[Validation Layer]
        F[Business Logic]
        G[Prisma ORM]
    end
    
    subgraph "Database"
        H[PostgreSQL]
        I[Full-text Search]
    end
    
    A --> D
    B --> D
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    G --> I
```

## Components and Interfaces

### Frontend Components

**Core Components:**
- `TaskList` - Displays paginated list of tasks with sorting and filtering
- `TaskForm` - Handles task creation and editing with validation
- `TaskCard` - Individual task display with quick actions
- `SearchBar` - Search interface with filters for status, dates, and text
- `ProgressBar` - Visual progress indicator component
- `StatusBadge` - Status display with color coding
- `DatePicker` - Date selection component for start/end dates
- `ConfirmDialog` - Reusable confirmation dialog for deletions

**Layout Components:**
- `Header` - Application header with navigation
- `Sidebar` - Navigation and filter sidebar
- `Layout` - Main application layout wrapper

### Backend API Endpoints

**Task Management:**
```typescript
GET    /api/tasks              // Get all tasks with optional query parameters
POST   /api/tasks              // Create new task
GET    /api/tasks/:id          // Get specific task
PUT    /api/tasks/:id          // Update task
DELETE /api/tasks/:id          // Delete task
GET    /api/tasks/search       // Search tasks with filters
```

**Query Parameters for GET /api/tasks:**
- `page` - Pagination page number
- `limit` - Items per page
- `status` - Filter by status
- `startDate` - Filter by start date range
- `endDate` - Filter by end date range
- `search` - Text search in description
- `sortBy` - Sort field (createdAt, startDate, endDate, progress)
- `sortOrder` - Sort direction (asc, desc)

### Request/Response Schemas

**Task Schema:**
```typescript
interface Task {
  id: string;
  description: string;
  startDate: Date;
  endDate?: Date;
  progress: number; // 0-100
  status: 'Not Started' | 'In Progress' | 'Completed' | 'On Hold';
  createdAt: Date;
  updatedAt: Date;
}

interface CreateTaskRequest {
  description: string;
  startDate: string; // ISO date string
  endDate?: string;  // ISO date string
}

interface UpdateTaskRequest {
  description?: string;
  startDate?: string;
  endDate?: string;
  progress?: number;
  status?: TaskStatus;
}

interface SearchTasksRequest {
  query?: string;
  status?: TaskStatus;
  startDateFrom?: string;
  startDateTo?: string;
  endDateFrom?: string;
  endDateTo?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
```

## Data Models

### Database Schema

**Tasks Table:**
```sql
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  status VARCHAR(20) NOT NULL DEFAULT 'Not Started' 
    CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'On Hold')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  search_vector TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', description)) STORED
);

-- Indexes for performance
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_start_date ON tasks(start_date);
CREATE INDEX idx_tasks_end_date ON tasks(end_date);
CREATE INDEX idx_tasks_progress ON tasks(progress);
CREATE INDEX idx_tasks_search ON tasks USING GIN(search_vector);
CREATE INDEX idx_tasks_created_at ON tasks(created_at);
```

**Prisma Schema:**
```prisma
model Task {
  id          String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  description String
  startDate   DateTime @map("start_date") @db.Date
  endDate     DateTime? @map("end_date") @db.Date
  progress    Int      @default(0)
  status      TaskStatus @default(NOT_STARTED)
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("tasks")
}

enum TaskStatus {
  NOT_STARTED @map("Not Started")
  IN_PROGRESS @map("In Progress")
  COMPLETED   @map("Completed")
  ON_HOLD     @map("On Hold")
}
```

### Business Logic Rules

**Status Management:**
- When progress is set to 100%, automatically update status to "Completed"
- When progress is set to 0%, keep status as "Not Started" or allow manual override
- When progress is between 1-99%, set status to "In Progress" if currently "Not Started"
- Manual status changes override automatic status updates

**Validation Rules:**
- Description: Required, 1-500 characters
- Start Date: Required, cannot be in the past (for new tasks)
- End Date: Optional, must be after start date if provided
- Progress: Integer between 0-100
- Status: Must be one of the defined enum values

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Let me analyze the acceptance criteria to determine which ones can be tested as properties:

### Property 1: Task Creation with Valid Data
*For any* valid task data (description and start date provided, optional end date), creating a task should result in a new task being stored with the provided information, default progress of 0%, status "Not Started", and a unique identifier.
**Validates: Requirements 1.1, 1.4, 1.5**

### Property 2: Task Creation Input Validation
*For any* invalid task data (missing description or start date, invalid date formats, invalid progress/status values), the system should reject the creation and return appropriate error messages.
**Validates: Requirements 1.2, 2.5, 5.1, 5.4**

### Property 3: Task Update Persistence
*For any* existing task and valid update data, updating the task should persist all changes and the updated task should be retrievable with the new values.
**Validates: Requirements 2.2, 2.3, 6.1**

### Property 4: Automatic Status Updates
*For any* task, when progress is set to 100%, the status should automatically become "Completed"; when progress is set between 1-99% and current status is "Not Started", status should become "In Progress".
**Validates: Requirements 2.4, 5.2, 5.3**

### Property 5: Task Deletion
*For any* existing task, when deletion is confirmed, the task should be permanently removed from the system and no longer retrievable.
**Validates: Requirements 3.2, 3.3**

### Property 6: Search by Description
*For any* search query and set of tasks, the search results should include only tasks whose descriptions contain the search text (case-insensitive).
**Validates: Requirements 4.1, 4.2**

### Property 7: Search by Status
*For any* status value and set of tasks, filtering by that status should return only tasks with that exact status.
**Validates: Requirements 4.3**

### Property 8: Search by Date Range
*For any* date range and set of tasks, the search should return only tasks whose start date or end date falls within the specified range.
**Validates: Requirements 4.4**

### Property 9: Data Persistence Round Trip
*For any* task operation (create, update, delete), the changes should be immediately persisted and retrievable in subsequent operations.
**Validates: Requirements 6.1, 6.2, 6.4**

### Property 10: Task Display Completeness
*For any* task being displayed, the rendered output should include description, start date, end date (if present), progress, and status information.
**Validates: Requirements 7.2**

## Error Handling

### Client-Side Error Handling
- **Form Validation**: Real-time validation with user-friendly error messages
- **Network Errors**: Retry mechanisms with exponential backoff for failed requests
- **Loading States**: Loading indicators during API calls
- **Error Boundaries**: React error boundaries to catch and display component errors gracefully

### Server-Side Error Handling
- **Input Validation**: Comprehensive validation using Zod schemas
- **Database Errors**: Proper error handling for connection issues, constraint violations
- **HTTP Status Codes**: Appropriate status codes (400 for validation, 404 for not found, 500 for server errors)
- **Error Logging**: Structured logging for debugging and monitoring

### Error Response Format
```typescript
interface ErrorResponse {
  error: {
    message: string;
    code: string;
    details?: Record<string, string[]>; // Field-specific validation errors
  };
}
```

## Testing Strategy

### Dual Testing Approach

The application will use both unit tests and property-based tests to ensure comprehensive coverage:

**Unit Tests:**
- Test specific examples and edge cases
- Verify integration points between components
- Test error conditions and boundary values
- Focus on concrete scenarios that demonstrate correct behavior

**Property-Based Tests:**
- Verify universal properties across all inputs using **fast-check** library
- Test with randomized inputs to catch edge cases
- Each property test will run minimum 100 iterations
- Validate the correctness properties defined in this document

### Testing Configuration

**Property-Based Testing with fast-check:**
- Each correctness property will be implemented as a property-based test
- Tests will be tagged with comments referencing the design document property
- Tag format: **Feature: task-tracking, Property {number}: {property_text}**
- Minimum 100 iterations per property test to ensure thorough coverage

**Unit Testing:**
- **Frontend**: Vitest + React Testing Library for component testing
- **Backend**: Jest + Supertest for API endpoint testing
- **Database**: In-memory PostgreSQL for isolated testing

### Test Organization
```
tests/
├── unit/
│   ├── components/     # React component tests
│   ├── api/           # API endpoint tests
│   └── utils/         # Utility function tests
├── integration/       # End-to-end API tests
└── properties/        # Property-based tests
    ├── task-creation.test.ts
    ├── task-updates.test.ts
    ├── search.test.ts
    └── persistence.test.ts
```

### Test Data Management
- **Factories**: Use factory functions to generate test data
- **Fixtures**: Predefined test data for consistent scenarios
- **Cleanup**: Automatic test database cleanup between tests
- **Generators**: Custom fast-check generators for domain objects (tasks, dates, statuses)

This comprehensive testing strategy ensures both specific functionality works correctly (unit tests) and universal properties hold across all possible inputs (property-based tests), providing confidence in the system's correctness and reliability.