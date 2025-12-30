# Design Document: Date Picker Timezone Fix

## Overview

This design addresses the critical timezone handling issue in the task management system where date pickers display dates that are one day off from selected dates. The solution maintains UTC timestamp storage in the database while implementing proper timezone conversion logic to preserve user-intended dates throughout the system.

The core issue is that the current system incorrectly converts between local dates (from HTML5 date pickers) and UTC timestamps, causing date shifts. The fix involves implementing timezone-aware conversion logic that preserves the user's intended date regardless of their timezone.

## Architecture

### Current Problematic Flow
1. User selects "2024-12-30" in date picker
2. Frontend converts to `new Date("2024-12-30").toISOString()` → `"2024-12-30T00:00:00.000Z"` (but may become `"2024-12-29T18:00:00.000Z"` in some timezones)
3. Backend stores UTC timestamp
4. When retrieved, UTC timestamp converts back to local time, showing "2024-12-29"

### New Correct Flow
1. User selects "2024-12-30" in date picker
2. Frontend detects user timezone (e.g., "America/New_York")
3. Frontend sends `{ date: "2024-12-30", timezone: "America/New_York" }` to API
4. Backend converts to UTC timestamp representing "2024-12-30 00:00:00" in user's timezone
5. When retrieved, backend converts UTC back to user's timezone, preserving "2024-12-30"

## Components and Interfaces

### Frontend Components

#### Enhanced DatePicker Component
```typescript
interface DatePickerProps {
  value?: string // YYYY-MM-DD format
  onChange: (date: string) => void // Emits YYYY-MM-DD format
  timezone?: string // User's timezone (auto-detected)
  label?: string
  required?: boolean
  error?: string
}
```

**Key Changes:**
- Input/output uses YYYY-MM-DD format consistently
- No internal timezone conversions
- Relies on parent components for timezone handling

#### Timezone Detection Service
```typescript
interface TimezoneService {
  getUserTimezone(): string // Returns IANA timezone (e.g., "America/New_York")
  formatDateForDisplay(utcDate: string, timezone: string): string
  formatDateForPicker(utcDate: string, timezone: string): string // Returns YYYY-MM-DD
}
```

#### Enhanced TaskForm Component
```typescript
interface TaskFormData {
  description: string
  startDate: string // YYYY-MM-DD format
  endDate?: string  // YYYY-MM-DD format
  progress: number
  status: TaskStatus
}
```

**Key Changes:**
- Form data uses YYYY-MM-DD format
- Includes user timezone in API requests
- Handles UTC-to-local conversion for editing

### Backend Components

#### Enhanced API Endpoints
```typescript
interface CreateTaskRequest {
  description: string
  startDate: string    // YYYY-MM-DD format
  endDate?: string     // YYYY-MM-DD format
  timezone: string     // User's IANA timezone
}

interface UpdateTaskRequest {
  description?: string
  startDate?: string   // YYYY-MM-DD format
  endDate?: string     // YYYY-MM-DD format
  progress?: number
  status?: TaskStatus
  timezone?: string    // User's IANA timezone for date fields
}
```

#### Timezone Conversion Service
```typescript
interface TimezoneConverter {
  // Convert local date to UTC timestamp preserving the date in user's timezone
  localDateToUTC(localDate: string, timezone: string): Date
  
  // Convert UTC timestamp to local date in user's timezone
  utcToLocalDate(utcDate: Date, timezone: string): string
  
  // Convert date range for database queries
  dateRangeToUTC(startDate: string, endDate: string, timezone: string): {
    startUTC: Date
    endUTC: Date
  }
}
```

### Database Schema

**No changes required** - continue using existing TIMESTAMP WITH TIME ZONE fields:
```sql
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  start_date TIMESTAMP WITH TIME ZONE NOT NULL,
  end_date TIMESTAMP WITH TIME ZONE,
  progress INTEGER DEFAULT 0,
  status VARCHAR(20) DEFAULT 'NOT_STARTED',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Data Models

### Frontend Task Model
```typescript
interface Task {
  id: string
  description: string
  startDate: string    // YYYY-MM-DD format for display
  endDate?: string     // YYYY-MM-DD format for display
  progress: number
  status: TaskStatus
  createdAt: string    // ISO string for timestamps
  updatedAt: string    // ISO string for timestamps
}
```

### Backend Task Model
```typescript
interface TaskEntity {
  id: string
  description: string
  start_date: Date     // UTC timestamp
  end_date?: Date      // UTC timestamp
  progress: number
  status: string
  created_at: Date     // UTC timestamp
  updated_at: Date     // UTC timestamp
}
```

### API Response Transformation
```typescript
interface TaskResponse {
  id: string
  description: string
  startDate: string    // Converted to YYYY-MM-DD in user's timezone
  endDate?: string     // Converted to YYYY-MM-DD in user's timezone
  progress: number
  status: TaskStatus
  createdAt: string    // ISO string (keep as UTC for timestamps)
  updatedAt: string    // ISO string (keep as UTC for timestamps)
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Date Selection Consistency
*For any* date selected in a date picker, the displayed date should match the selected date exactly, regardless of internal timezone conversions.
**Validates: Requirements 1.1**

### Property 2: Round-trip Date Preservation
*For any* user-selected date and timezone combination, storing the date and then retrieving it should display the same date in the user's timezone.
**Validates: Requirements 1.2, 1.3**

### Property 3: Edit Form Date Accuracy
*For any* existing task, when opened for editing, the date picker should show the same date that was originally selected by the user.
**Validates: Requirements 1.4**

### Property 4: Timezone Conversion Correctness
*For any* local date and valid timezone, converting to UTC and back should preserve the original date in that timezone.
**Validates: Requirements 2.3, 2.4**

### Property 5: API Date Format Consistency
*For any* date transmitted between frontend and backend, the user's intended date should be preserved regardless of timezone differences.
**Validates: Requirements 1.5, 3.3**

### Property 6: UTC Storage Verification
*For any* task date stored in the database, it should be stored as a UTC timestamp that correctly represents the user's intended date.
**Validates: Requirements 2.1, 2.2**

### Property 7: Date Range Query Accuracy
*For any* date range search across timezone boundaries, the results should include all tasks that fall within the specified date range in the user's timezone.
**Validates: Requirements 4.4, 4.5**

### Property 8: Timezone Detection Reliability
*For any* user accessing the application, the system should correctly detect and use their timezone for date conversions.
**Validates: Requirements 5.1, 5.2**

### Property 9: Fallback Behavior Consistency
*For any* request missing timezone information, the system should use UTC as default and maintain consistent behavior.
**Validates: Requirements 5.4**

### Property 10: Cross-timezone Date Consistency
*For any* date selected by users in different timezones, the same calendar date should be preserved and displayed correctly for each user.
**Validates: Requirements 3.1, 3.4, 3.5**

## Error Handling

### Frontend Error Handling
- **Invalid Date Format**: Display user-friendly error messages for malformed dates
- **Timezone Detection Failure**: Fall back to UTC with user notification
- **API Communication Errors**: Retry logic with exponential backoff
- **Date Conversion Errors**: Log errors and display fallback dates

### Backend Error Handling
- **Invalid Timezone**: Validate IANA timezone strings, reject invalid ones
- **Date Parsing Errors**: Return 400 Bad Request with specific error details
- **Database Constraint Violations**: Handle date range validation errors
- **Timezone Conversion Failures**: Log errors and use UTC fallback

### Edge Cases
- **Daylight Saving Time Transitions**: Handle DST boundaries correctly
- **Invalid Date Ranges**: Validate that end dates are after start dates
- **Leap Years**: Ensure February 29th is handled correctly
- **Year Boundaries**: Handle dates spanning year changes properly

## Testing Strategy

### Unit Testing
- Test timezone conversion functions with known input/output pairs
- Test date picker component with various date formats
- Test API endpoints with different timezone scenarios
- Test error handling for invalid dates and timezones

### Property-Based Testing
- Generate random dates and timezones to test round-trip conversion
- Test date range queries with random date boundaries
- Verify timezone detection across different browser environments
- Test DST transition handling with generated edge cases

### Integration Testing
- End-to-end date selection and storage workflows
- Cross-timezone user scenarios
- Date range search functionality
- Task editing with date modifications

### Testing Configuration
- Minimum 100 iterations per property test
- Each property test references its design document property
- Tag format: **Feature: date-picker-fix, Property {number}: {property_text}**
- Test across multiple timezones: UTC, EST, PST, GMT+8, GMT-5
- Include DST transition dates in test data

## Implementation Plan

### Phase 1: Backend Timezone Service
1. Implement TimezoneConverter service with proper IANA timezone support
2. Update API endpoints to accept timezone parameter
3. Modify task creation/update logic to use timezone-aware conversions
4. Add timezone validation and error handling

### Phase 2: Frontend Timezone Detection
1. Implement TimezoneService for browser timezone detection
2. Update DatePicker component to use YYYY-MM-DD format consistently
3. Modify TaskForm to include timezone in API requests
4. Update date display formatting throughout the application

### Phase 3: API Integration
1. Update API request/response handling for new date formats
2. Implement proper error handling for timezone-related issues
3. Add logging for timezone conversion operations
4. Update API documentation with new timezone requirements

### Phase 4: Testing and Validation
1. Implement comprehensive property-based tests
2. Add integration tests for cross-timezone scenarios
3. Test DST transition handling
4. Validate with users in different timezones

### Phase 5: Data Migration (if needed)
1. Analyze existing data for timezone-related issues
2. Create migration scripts to correct any date discrepancies
3. Validate migrated data accuracy
4. Provide rollback procedures if needed