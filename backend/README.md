# Task Tracking Backend

Node.js/Express API server for the task tracking application.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your database credentials
   ```

3. Set up database:
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. Start development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm run start` - Start production server
- `npm test` - Run Jest tests
- `npm run db:generate` - Generate Prisma client
- `npm run db:push` - Push schema to database
- `npm run db:migrate` - Run database migrations
- `npm run db:studio` - Open Prisma Studio

## API Endpoints

- `GET /health` - Health check endpoint
- `GET /api/*` - API routes (to be implemented)

## Database

Uses PostgreSQL with Prisma ORM. Schema defined in `prisma/schema.prisma`.

## Testing

Uses Jest with Supertest for API testing and fast-check for property-based testing.