import * as fc from 'fast-check';
import { CreateTaskSchema, UpdateTaskSchema, TaskStatusEnum } from './task';
import { formatTaskForDisplay, validateTaskDisplay } from '../utils/taskDisplay';
import { Task } from '@prisma/client';

describe('Task Data Model Validation', () => {
  describe('Property 2: Task Creation Input Validation', () => {
    // Feature: task-tracking, Property 2: Task Creation Input Validation
    it('should reject invalid task creation data', () => {
      fc.assert(
        fc.property(
          fc.oneof(
            // Invalid description cases
            fc.record({
              description: fc.oneof(
                fc.constant(''), // empty string
                fc.constant(undefined), // missing
                fc.constant(null), // null
                fc.string({ minLength: 501 }) // too long
              ),
              startDate: fc.date().map(d => d.toISOString()),
              endDate: fc.option(fc.date().map(d => d.toISOString()))
            }),
            // Invalid startDate cases
            fc.record({
              description: fc.string({ minLength: 1, maxLength: 500 }),
              startDate: fc.oneof(
                fc.constant(''), // empty string
                fc.constant('invalid-date'), // invalid format
                fc.constant('2023-13-45'), // invalid date
                fc.constant(undefined), // missing
                fc.constant(null) // null
              ),
              endDate: fc.option(fc.date().map(d => d.toISOString()))
            }),
            // Invalid endDate cases
            fc.record({
              description: fc.string({ minLength: 1, maxLength: 500 }),
              startDate: fc.date().map(d => d.toISOString()),
              endDate: fc.oneof(
                fc.constant('invalid-date'), // invalid format
                fc.constant('2023-13-45'), // invalid date
                fc.constant('not-a-date') // completely invalid
              )
            })
          ),
          (invalidData) => {
            const result = CreateTaskSchema.safeParse(invalidData);
            expect(result.success).toBe(false);
            if (!result.success) {
              expect(result.error.issues.length).toBeGreaterThan(0);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    // Feature: task-tracking, Property 2: Task Creation Input Validation - Update validation
    it('should reject invalid task update data', () => {
      fc.assert(
        fc.property(
          fc.oneof(
            // Invalid description in updates
            fc.record({
              description: fc.oneof(
                fc.constant(''), // empty string
                fc.string({ minLength: 501 }) // too long
              )
            }),
            // Invalid progress values
            fc.record({
              progress: fc.oneof(
                fc.integer({ max: -1 }), // negative
                fc.integer({ min: 101 }), // over 100
                fc.float(), // non-integer
                fc.constant('50') // string instead of number
              )
            }),
            // Invalid status values
            fc.record({
              status: fc.oneof(
                fc.constant('Invalid Status'), // not in enum
                fc.constant(''), // empty string
                fc.constant(123) // number instead of string
              )
            }),
            // Invalid date formats in updates
            fc.record({
              startDate: fc.oneof(
                fc.constant('invalid-date'),
                fc.constant('2023-13-45'),
                fc.constant('')
              )
            }),
            fc.record({
              endDate: fc.oneof(
                fc.constant('invalid-date'),
                fc.constant('2023-13-45'),
                fc.constant('')
              )
            }),
            // Empty update object (no fields provided)
            fc.record({})
          ),
          (invalidUpdateData) => {
            const result = UpdateTaskSchema.safeParse(invalidUpdateData);
            expect(result.success).toBe(false);
            if (!result.success) {
              expect(result.error.issues.length).toBeGreaterThan(0);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    // Feature: task-tracking, Property 2: Task Creation Input Validation - Valid data acceptance
    it('should accept valid task creation data', () => {
      fc.assert(
        fc.property(
          fc.record({
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()),
            endDate: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()), { nil: undefined })
          }),
          (validData) => {
            const result = CreateTaskSchema.safeParse(validData);
            expect(result.success).toBe(true);
            if (result.success) {
              expect(result.data.description).toBe(validData.description);
              expect(result.data.startDate).toBe(validData.startDate);
              expect(result.data.endDate).toBe(validData.endDate);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    // Feature: task-tracking, Property 2: Task Creation Input Validation - Valid update data acceptance
    it('should accept valid task update data', () => {
      fc.assert(
        fc.property(
          fc.record({
            description: fc.option(fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0), { nil: undefined }),
            startDate: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()), { nil: undefined }),
            endDate: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()), { nil: undefined }),
            progress: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
            status: fc.option(fc.constantFrom('Not Started', 'In Progress', 'Completed', 'On Hold'), { nil: undefined })
          }).filter(data => {
            // Ensure at least one field is defined for a valid update
            return Object.entries(data).some(([key, value]) => value !== undefined);
          }),
          (validUpdateData) => {
            const result = UpdateTaskSchema.safeParse(validUpdateData);
            expect(result.success).toBe(true);
            if (result.success) {
              if (validUpdateData.description !== undefined) {
                expect(result.data.description).toBe(validUpdateData.description);
              }
              if (validUpdateData.progress !== undefined) {
                expect(result.data.progress).toBe(validUpdateData.progress);
              }
              if (validUpdateData.status !== undefined) {
                expect(result.data.status).toBe(validUpdateData.status);
              }
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 10: Task Display Completeness', () => {
    // Feature: task-tracking, Property 10: Task Display Completeness
    it('should include all required information when displaying tasks', () => {
      fc.assert(
        fc.property(
          fc.record({
            id: fc.uuid(),
            description: fc.string({ minLength: 1, maxLength: 500 }),
            startDate: fc.date(),
            endDate: fc.option(fc.date()),
            progress: fc.integer({ min: 0, max: 100 }),
            status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
            createdAt: fc.date(),
            updatedAt: fc.date(),
          }),
          (taskData) => {
            // Create a mock Task object that matches Prisma's Task type
            const task: Task = {
              id: taskData.id,
              description: taskData.description,
              startDate: taskData.startDate,
              endDate: taskData.endDate || null,
              progress: taskData.progress,
              status: taskData.status as any, // Type assertion for enum
              createdAt: taskData.createdAt,
              updatedAt: taskData.updatedAt,
            };

            // Format the task for display
            const displayData = formatTaskForDisplay(task);

            // Validate that all required information is present
            expect(validateTaskDisplay(displayData)).toBe(true);

            // Verify specific fields are included
            expect(displayData.description).toBe(task.description);
            expect(displayData.startDate).toBe(task.startDate.toISOString());
            expect(displayData.progress).toBe(task.progress);
            expect(displayData.status).toBe(task.status);
            expect(displayData.createdAt).toBe(task.createdAt.toISOString());
            expect(displayData.updatedAt).toBe(task.updatedAt.toISOString());

            // Verify endDate handling (present if task has endDate, undefined otherwise)
            if (task.endDate) {
              expect(displayData.endDate).toBe(task.endDate.toISOString());
            } else {
              expect(displayData.endDate).toBeUndefined();
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});