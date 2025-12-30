# Task Tracking Frontend

React frontend application for the task tracking system.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start development server:
   ```bash
   npm run dev
   ```

The application will be available at `http://localhost:5173`.

## Scripts

- `npm run dev` - Start Vite development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm test` - Run Vitest tests
- `npm run lint` - Run ESLint

## Technology Stack

- **React 18** - UI library
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Styling
- **React Hook Form** - Form management
- **TanStack Query** - Data fetching and caching
- **React Router** - Client-side routing

## Project Structure

```
src/
├── components/     # Reusable UI components
├── pages/         # Page components
├── types/         # TypeScript type definitions
├── test/          # Test setup and utilities
├── App.tsx        # Main app component
├── main.tsx       # Application entry point
└── index.css      # Global styles
```

## Testing

Uses Vitest with React Testing Library for component testing and fast-check for property-based testing.