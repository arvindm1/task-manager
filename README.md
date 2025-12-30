# Task Tracking Web Application

A full-stack web application for comprehensive task management built with React, Node.js, Express, and PostgreSQL.

## Project Structure

```
task-tracking-app/
├── backend/          # Node.js/Express API server
├── frontend/         # React frontend application
├── package.json      # Root package.json with workspace scripts
└── README.md         # This file
```

## Prerequisites

- Node.js 18+ 
- PostgreSQL 14+
- npm or yarn

## Quick Start

1. **Clone and install dependencies:**
   ```bash
   npm install
   cd backend && npm install
   cd ../frontend && npm install
   ```

2. **Set up the database:**
   ```bash
   # Create PostgreSQL database named 'task_tracking'
   createdb task_tracking
   
   # Update backend/.env with your database credentials
   cp backend/.env.example backend/.env
   # Edit backend/.env with your PostgreSQL connection string
   ```

3. **Initialize the database:**
   ```bash
   cd backend
   npm run db:generate
   npm run db:push
   ```

4. **Start development servers:**
   ```bash
   # From root directory - starts both backend and frontend
   npm run dev
   
   # Or start individually:
   npm run dev:backend   # Backend on http://localhost:3001
   npm run dev:frontend  # Frontend on http://localhost:5173
   ```

## Development

### Backend (Node.js/Express)

- **Location:** `./backend/`
- **Port:** 3001
- **API Base:** `http://localhost:3001/api`
- **Health Check:** `http://localhost:3001/health`

**Available Scripts:**
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm test` - Run tests
- `npm run db:generate` - Generate Prisma client
- `npm run db:push` - Push schema changes to database
- `npm run db:migrate` - Run database migrations
- `npm run db:studio` - Open Prisma Studio

### Frontend (React/Vite)

- **Location:** `./frontend/`
- **Port:** 5173
- **URL:** `http://localhost:5173`

**Available Scripts:**
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm test` - Run tests
- `npm run preview` - Preview production build

## Technology Stack

### Backend
- **Node.js** - JavaScript runtime
- **Express.js** - Web framework
- **TypeScript** - Type-safe JavaScript
- **Prisma** - Database ORM
- **PostgreSQL** - Database
- **Zod** - Schema validation
- **Jest** - Testing framework
- **fast-check** - Property-based testing

### Frontend
- **React 18** - UI library
- **TypeScript** - Type-safe JavaScript
- **Vite** - Build tool
- **Tailwind CSS** - CSS framework
- **React Hook Form** - Form management
- **TanStack Query** - Data fetching
- **React Router** - Routing
- **Vitest** - Testing framework

## Database Schema

The application uses a single `tasks` table with the following structure:

```sql
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  status VARCHAR(20) NOT NULL DEFAULT 'Not Started',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## API Endpoints

Once implemented, the API will provide the following endpoints:

- `GET /api/tasks` - List all tasks
- `POST /api/tasks` - Create new task
- `GET /api/tasks/:id` - Get specific task
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task
- `GET /api/tasks/search` - Search tasks

## Testing

The application includes comprehensive testing with both unit tests and property-based tests:

```bash
# Run all tests
npm test

# Run backend tests
npm run test:backend

# Run frontend tests
npm run test:frontend
```

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/task_tracking?schema=public"
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

## Implementation Status

This project structure has been set up as part of Task 1. Subsequent tasks will implement:

- Database models and API endpoints
- Task CRUD operations
- Search functionality
- Frontend components and UI
- Testing suite

## Contributing

This project follows the spec-driven development methodology. See `.kiro/specs/task-tracking/` for detailed requirements, design, and implementation tasks.