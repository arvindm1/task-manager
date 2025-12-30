# Implementation Plan: Date Picker Timezone Fix

## Overview

This implementation plan addresses the timezone handling issue in date pickers by implementing proper timezone conversion logic while maintaining UTC storage. The plan follows a 5-phase approach: backend timezone service, frontend timezone detection, API integration, testing, and optional data migration.

## Tasks

- [x] 1. Phase 1: Backend Timezone Service Implementation
  - Implement core timezone conversion logic and update API endpoints
  - _Requirements: 2.3, 2.4, 4.1, 4.2, 4.3_

- [x] 1.1 Create timezone conversion service
  - Create `TimezoneConverter` class with methods for local-to-UTC and UTC-to-local conversion
  - Use `date-fns-tz` library for reliable timezone handling
  - Implement `localDateToUTC()`, `utcToLocalDate()`, and `dateRangeToUTC()` methods
  - _Requirements: 2.3, 2.4, 4.1_

- [x] 1.2 Write property test for timezone conversion service
  - **Property 4: Timezone Conversion Correctness**
  - **Validates: Requirements 2.3, 2.4**

- [x] 1.3 Update task creation API endpoint
  - Modify POST `/api/tasks` to accept timezone parameter in request body
  - Update `CreateTaskSchema` to include required timezone field
  - Implement timezone-aware date conversion in task creation logic
  - _Requirements: 4.1, 4.2_

- [x] 1.4 Write property test for task creation with timezone
  - **Property 2: Round-trip Date Preservation**
  - **Validates: Requirements 1.2, 1.3**

- [x] 1.5 Update task update API endpoint
  - Modify PUT `/api/tasks/:id` to accept timezone parameter for date fields
  - Update `UpdateTaskSchema` to include optional timezone field
  - Implement timezone-aware date conversion in task update logic
  - _Requirements: 4.1, 4.2_

- [x] 1.6 Write property test for task updates with timezone
  - **Property 3: Edit Form Date Accuracy**
  - **Validates: Requirements 1.4**

- [x] 1.7 Update task retrieval API endpoints
  - Modify GET `/api/tasks` and GET `/api/tasks/:id` to accept timezone query parameter
  - Implement UTC-to-local date conversion in response formatting
  - Return dates in YYYY-MM-DD format for date fields, ISO strings for timestamps
  - _Requirements: 4.3_

- [ ] 1.8 Write property test for task retrieval with timezone
  - **Property 6: UTC Storage Verification**
  - **Validates: Requirements 2.1, 2.2**

- [x] 2. Phase 2: Frontend Timezone Detection and Date Handling
  - Implement browser timezone detection and update date picker components
  - _Requirements: 5.1, 5.2, 3.1, 3.2_

- [x] 2.1 Create timezone detection service
  - Create `TimezoneService` class using `Intl.DateTimeFormat().resolvedOptions().timeZone`
  - Implement `getUserTimezone()`, `formatDateForDisplay()`, and `formatDateForPicker()` methods
  - Add fallback to UTC when timezone detection fails
  - _Requirements: 5.1, 5.4_

- [x] 2.2 Write property test for timezone detection
  - **Property 8: Timezone Detection Reliability**
  - **Validates: Requirements 5.1, 5.2**

- [x] 2.3 Update DatePicker component
  - Modify DatePicker to consistently use YYYY-MM-DD format for input/output
  - Remove internal timezone conversions from date picker logic
  - Update `formatDateForInput()` method to handle string dates directly
  - _Requirements: 3.1, 3.2_

- [x] 2.4 Write property test for date picker consistency
  - **Property 1: Date Selection Consistency**
  - **Validates: Requirements 1.1**

- [x] 2.5 Update TaskForm component
  - Integrate TimezoneService to detect user timezone
  - Modify form submission to include timezone in API requests
  - Update date field handling to use YYYY-MM-DD format consistently
  - _Requirements: 3.2, 3.3_

- [x] 2.6 Write property test for task form date handling
  - **Property 5: API Date Format Consistency**
  - **Validates: Requirements 1.5, 3.3**

- [x] 2.7 Update SearchBar component
  - Modify date range filters to include timezone in search requests
  - Update date picker integration to use consistent YYYY-MM-DD format
  - Ensure date range queries preserve user timezone context
  - _Requirements: 3.3, 4.4_

- [ ] 2.8 Write property test for search date ranges
  - **Property 7: Date Range Query Accuracy**
  - **Validates: Requirements 4.4, 4.5**

- [x] 3. Phase 3: API Integration and Response Handling
  - Update API communication layer and response processing
  - _Requirements: 1.5, 3.4, 4.3_

- [x] 3.1 Update API client for timezone support
  - Modify `api.ts` to automatically include user timezone in requests with date fields
  - Update request interceptors to add timezone header or parameter
  - Implement response transformation for date fields
  - _Requirements: 3.3, 3.4_

- [ ] 3.2 Write property test for API timezone handling
  - **Property 5: API Date Format Consistency**
  - **Validates: Requirements 1.5, 3.3**

- [x] 3.3 Update task hooks for timezone-aware requests
  - Modify `useTasks`, `useCreateTask`, `useUpdateTask` hooks to include timezone
  - Update query key generation to account for timezone parameter
  - Ensure proper cache invalidation with timezone context
  - _Requirements: 3.4_

- [ ] 3.4 Write property test for task hooks timezone handling
  - **Property 10: Cross-timezone Date Consistency**
  - **Validates: Requirements 3.1, 3.4, 3.5**

- [x] 3.5 Update TaskCard and display components
  - Modify date display formatting to use user's timezone
  - Update `formatDate()` utility to handle timezone-aware formatting
  - Ensure consistent date display across all UI components
  - _Requirements: 3.5_

- [ ] 3.6 Write property test for date display consistency
  - **Property 10: Cross-timezone Date Consistency**
  - **Validates: Requirements 3.1, 3.4, 3.5**

- [x] 4. Checkpoint - Core functionality complete
  - Ensure all timezone conversion logic is working correctly, ask the user if questions arise.

- [x] 5. Phase 4: Error Handling and Edge Cases
  - Implement comprehensive error handling for timezone-related issues
  - _Requirements: 5.4_

- [x] 5.1 Add backend error handling for timezone issues
  - Implement timezone validation for IANA timezone strings
  - Add error responses for invalid timezone parameters
  - Implement fallback behavior when timezone conversion fails
  - _Requirements: 5.4_

- [ ]* 5.2 Write property test for error handling
  - **Property 9: Fallback Behavior Consistency**
  - **Validates: Requirements 5.4**

- [x] 5.3 Add frontend error handling for timezone detection
  - Implement fallback to UTC when browser timezone detection fails
  - Add user notification for timezone-related errors
  - Implement retry logic for API timezone errors
  - _Requirements: 5.4_

- [ ]* 5.4 Write unit tests for error scenarios
  - Test invalid timezone handling
  - Test timezone detection failures
  - Test API error responses

- [x] 5.5 Handle DST and edge cases
  - Implement proper handling of Daylight Saving Time transitions
  - Add validation for leap years and invalid dates
  - Test year boundary transitions and month edge cases
  - _Requirements: 4.1, 4.2_

- [ ]* 5.6 Write property tests for edge cases
  - Test DST transition dates
  - Test leap year handling
  - Test invalid date ranges

- [x] 6. Phase 5: Testing and Validation
  - Implement comprehensive testing across different timezone scenarios
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 6.1 Create timezone test utilities
  - Create test helpers for mocking different user timezones
  - Implement test data generators for various timezone scenarios
  - Add utilities for testing DST transitions and edge cases

- [ ]* 6.2 Write integration tests for end-to-end workflows
  - Test complete task creation and editing workflows across timezones
  - Test search functionality with date ranges in different timezones
  - Test task display consistency across timezone changes

- [x] 6.3 Add cross-timezone validation tests
  - Test that same calendar date is preserved across different user timezones
  - Validate that date range searches work correctly across timezone boundaries
  - Test task editing preserves original user-intended dates

- [ ]* 6.4 Write property tests for cross-timezone scenarios
  - Generate random timezone combinations for comprehensive testing
  - Test date preservation across all supported timezones
  - Validate DST transition handling

- [x] 7. Final checkpoint - Complete testing validation
  - Ensure all tests pass and timezone handling works correctly across all scenarios, ask the user if questions arise.

- [x] 8. Phase 6: Optional Data Migration (if needed)
  - Analyze and correct any existing timezone-related data issues
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 8.1 Create data analysis script
  - Analyze existing task dates for potential timezone-related issues
  - Identify tasks that may have incorrect dates due to timezone conversion
  - Generate report of potentially affected data

- [x] 8.2 Create data migration script
  - Implement migration logic to correct timezone-shifted dates
  - Add validation to ensure migration accuracy
  - Implement rollback procedures for migration safety

- [x] 8.3 Validate migrated data
  - Test migrated data accuracy across different scenarios
  - Verify that corrected dates match user expectations
  - Generate migration completion report

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation of timezone functionality
- Property tests validate universal correctness properties across timezone scenarios
- Integration tests validate end-to-end timezone handling workflows
- The implementation maintains UTC storage while fixing user-facing date issues