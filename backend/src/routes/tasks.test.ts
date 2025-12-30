import request from 'supertest';
import express from 'express';
import { PrismaClient } from '@prisma/client';
import * as fc from 'fast-check';

// Mock PrismaClient at module level before importing the routes
const mockTaskCreate = jest.fn();
const mockTaskFindUnique = jest.fn();
const mockTaskFindMany = jest.fn();
const mockTaskCount = jest.fn();
const mockTaskUpdate = jest.fn();
const mockTaskDelete = jest.fn();
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    task: {
      create: mockTaskCreate,
      findUnique: mockTaskFindUnique,
      findMany: mockTaskFindMany,
      count: mockTaskCount,
      update: mockTaskUpdate,
      delete: mockTaskDelete
    }
  }))
}));

// Mock TimezoneConverter at module level before importing the routes
const mockLocalDateToUTC = jest.fn();
const mockUtcToLocalDate = jest.fn();
const mockSafeLocalDateToUTCWithDST = jest.fn();
const mockValidateTimezone = jest.fn();
const mockValidateDateRangeWithEdgeCases = jest.fn();

jest.mock('../services/TimezoneConverter', () => ({
  timezoneConverter: {
    localDateToUTC: mockLocalDateToUTC,
    utcToLocalDate: mockUtcToLocalDate,
    safeLocalDateToUTCWithDST: mockSafeLocalDateToUTCWithDST,
    validateTimezone: mockValidateTimezone,
    validateDateRangeWithEdgeCases: mockValidateDateRangeWithEdgeCases
  },
  TimezoneError: class TimezoneError extends Error {
    constructor(message: string, public code: string) {
      super(message);
      this.name = 'TimezoneError';
    }
  }
}));

import taskRoutes from './tasks';

// Create test app
const app = express();
app.use(express.json());
app.use('/api/tasks', taskRoutes);

describe('POST /api/tasks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default timezone converter mocks
    mockValidateTimezone.mockReturnValue(true);
    mockValidateDateRangeWithEdgeCases.mockReturnValue({
      isValid: true,
      errors: [],
      warnings: [],
      correctedStartDate: null,
      correctedEndDate: null
    });
  });

  describe('Property 1: Task Creation with Valid Data', () => {
    // Feature: task-tracking, Property 1: Task Creation with Valid Data
    it('should create task with valid data and return task with defaults', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()),
            endDate: fc.option(
              fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') }).map(d => d.toISOString())
            )
          }),
          async (validTaskData) => {
            // Ensure endDate is after startDate if provided
            if (validTaskData.endDate) {
              const startDate = new Date(validTaskData.startDate);
              const endDate = new Date(validTaskData.endDate);
              if (endDate <= startDate) {
                // Skip this test case if dates are invalid
                return;
              }
            }

            // Prepare the request data, omitting endDate if it's null
            const requestData: any = {
              description: validTaskData.description,
              startDate: validTaskData.startDate
            };
            
            if (validTaskData.endDate) {
              requestData.endDate = validTaskData.endDate;
            }

            // Mock the Prisma create method to return expected data
            const mockCreatedTask = {
              id: 'test-uuid-' + Math.random().toString(36).substr(2, 9),
              description: validTaskData.description,
              startDate: new Date(validTaskData.startDate),
              endDate: validTaskData.endDate ? new Date(validTaskData.endDate) : null,
              progress: 0,
              status: 'NOT_STARTED',
              createdAt: new Date(),
              updatedAt: new Date()
            };

            // Setup the mock for this specific test
            mockTaskCreate.mockResolvedValueOnce(mockCreatedTask);

            const response = await request(app)
              .post('/api/tasks')
              .send(requestData);

            // Verify successful creation
            expect(response.status).toBe(201);
            
            // Verify the response contains the expected data
            expect(response.body.description).toBe(validTaskData.description);
            expect(response.body.startDate).toBe(mockCreatedTask.startDate.toISOString());
            if (validTaskData.endDate) {
              expect(response.body.endDate).toBe(mockCreatedTask.endDate?.toISOString());
            } else {
              expect(response.body.endDate).toBeNull();
            }
            
            // Verify default values are set correctly
            expect(response.body.progress).toBe(0);
            expect(response.body.status).toBe('NOT_STARTED');
            
            // Verify unique identifier is assigned
            expect(response.body.id).toBeDefined();
            expect(typeof response.body.id).toBe('string');
            expect(response.body.id.length).toBeGreaterThan(0);
            
            // Verify timestamps are present
            expect(response.body.createdAt).toBeDefined();
            expect(response.body.updatedAt).toBeDefined();
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  it('should reject task with missing description', async () => {
    const taskData = {
      startDate: '2024-01-01T00:00:00.000Z'
    };

    const response = await request(app)
      .post('/api/tasks')
      .send(taskData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.description).toBeDefined();
  });

  it('should reject task with missing start date', async () => {
    const taskData = {
      description: 'Test task'
    };

    const response = await request(app)
      .post('/api/tasks')
      .send(taskData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.startDate).toBeDefined();
  });

  it('should reject task with end date before start date', async () => {
    const taskData = {
      description: 'Test task',
      startDate: '2024-01-15T00:00:00.000Z',
      endDate: '2024-01-01T00:00:00.000Z'
    };

    const response = await request(app)
      .post('/api/tasks')
      .send(taskData)
      .expect(400);

    expect(response.body.error.code).toBe('INVALID_DATE_RANGE');
  });

  it('should reject task with empty description', async () => {
    const taskData = {
      description: '',
      startDate: '2024-01-01T00:00:00.000Z'
    };

    const response = await request(app)
      .post('/api/tasks')
      .send(taskData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('should reject task with description too long', async () => {
    const taskData = {
      description: 'a'.repeat(501), // 501 characters, exceeds 500 limit
      startDate: '2024-01-01T00:00:00.000Z'
    };

    const response = await request(app)
      .post('/api/tasks')
      .send(taskData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  describe('Property 2: Round-trip Date Preservation', () => {
    /**
     * Property 2: Round-trip Date Preservation
     * Validates: Requirements 1.2, 1.3
     * 
     * For any user-selected date and timezone combination, storing the date 
     * and then retrieving it should display the same date in the user's timezone.
     */
    it('should preserve user-selected dates through create and retrieve operations', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.record({
              year: fc.integer({ min: 2020, max: 2030 }),
              month: fc.integer({ min: 1, max: 12 }),
              day: fc.integer({ min: 1, max: 28 }) // Use 28 to avoid leap year issues
            }).map(({ year, month, day }) => {
              const monthStr = month.toString().padStart(2, '0');
              const dayStr = day.toString().padStart(2, '0');
              return `${year}-${monthStr}-${dayStr}`;
            }),
            endDate: fc.option(
              fc.record({
                year: fc.integer({ min: 2020, max: 2030 }),
                month: fc.integer({ min: 1, max: 12 }),
                day: fc.integer({ min: 1, max: 28 })
              }).map(({ year, month, day }) => {
                const monthStr = month.toString().padStart(2, '0');
                const dayStr = day.toString().padStart(2, '0');
                return `${year}-${monthStr}-${dayStr}`;
              })
            ),
            timezone: fc.constantFrom(
              'UTC',
              'America/New_York',
              'America/Los_Angeles',
              'America/Chicago',
              'Europe/London',
              'Europe/Paris',
              'Europe/Berlin',
              'Asia/Tokyo',
              'Asia/Shanghai',
              'Australia/Sydney'
            )
          }),
          async (taskData) => {
            // Ensure endDate is after startDate if provided
            if (taskData.endDate && taskData.endDate <= taskData.startDate) {
              return; // Skip invalid date combinations
            }

            // Setup timezone converter mocks for this test case
            // Mock the conversion from local date to UTC (for storage)
            const startDateUTC = new Date(`${taskData.startDate}T12:00:00.000Z`); // Use noon UTC to avoid DST issues
            const endDateUTC = taskData.endDate ? new Date(`${taskData.endDate}T12:00:00.000Z`) : null;
            
            mockSafeLocalDateToUTCWithDST.mockImplementation((localDate: string, timezone: string) => {
              if (localDate === taskData.startDate) return startDateUTC;
              if (localDate === taskData.endDate) return endDateUTC;
              return new Date(`${localDate}T12:00:00.000Z`);
            });

            // Mock the conversion from UTC back to local date (for retrieval)
            mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
              // This is the key: we should get back the original local date
              if (utcDate.getTime() === startDateUTC.getTime()) return taskData.startDate;
              if (endDateUTC && utcDate.getTime() === endDateUTC.getTime()) return taskData.endDate;
              // For any other date, return YYYY-MM-DD format
              return utcDate.toISOString().split('T')[0];
            });

            // Prepare the request data
            const requestData: any = {
              description: taskData.description,
              startDate: taskData.startDate,
              timezone: taskData.timezone
            };
            
            if (taskData.endDate) {
              requestData.endDate = taskData.endDate;
            }

            // Generate a unique task ID for this test
            const taskId = 'test-uuid-' + Math.random().toString(36).substr(2, 9);

            // Mock the Prisma create method to return expected data with UTC dates
            const mockCreatedTask = {
              id: taskId,
              description: taskData.description,
              startDate: startDateUTC, // UTC timestamp as stored in database
              endDate: endDateUTC, // UTC timestamp as stored in database
              progress: 0,
              status: 'NOT_STARTED',
              createdAt: new Date(),
              updatedAt: new Date()
            };

            // Setup the mock for task creation
            mockTaskCreate.mockResolvedValueOnce(mockCreatedTask);

            // Create the task
            const createResponse = await request(app)
              .post('/api/tasks')
              .send(requestData);

            // Verify successful creation
            expect(createResponse.status).toBe(201);
            expect(createResponse.body.id).toBe(taskId);

            // Setup the mock for task retrieval
            mockTaskFindUnique.mockResolvedValueOnce(mockCreatedTask);

            // Retrieve the task with the same timezone
            const retrieveResponse = await request(app)
              .get(`/api/tasks/${taskId}`)
              .query({ timezone: taskData.timezone });

            // Verify successful retrieval
            expect(retrieveResponse.status).toBe(200);

            // CRITICAL: The retrieved dates should match the originally selected dates
            // This is the core of the round-trip preservation property
            expect(retrieveResponse.body.startDate).toBe(taskData.startDate);
            
            if (taskData.endDate) {
              expect(retrieveResponse.body.endDate).toBe(taskData.endDate);
            } else {
              expect(retrieveResponse.body.endDate).toBeNull();
            }

            // Verify other fields are preserved
            expect(retrieveResponse.body.description).toBe(taskData.description);
            expect(retrieveResponse.body.id).toBe(taskId);
            expect(retrieveResponse.body.progress).toBe(0);
            expect(retrieveResponse.body.status).toBe('NOT_STARTED');

            // Verify that the timezone converter was called correctly
            expect(mockSafeLocalDateToUTCWithDST).toHaveBeenCalledWith(taskData.startDate, taskData.timezone);
            if (taskData.endDate) {
              expect(mockSafeLocalDateToUTCWithDST).toHaveBeenCalledWith(taskData.endDate, taskData.timezone);
            }
            
            expect(mockUtcToLocalDate).toHaveBeenCalledWith(startDateUTC, taskData.timezone);
            if (taskData.endDate) {
              expect(mockUtcToLocalDate).toHaveBeenCalledWith(endDateUTC, taskData.timezone);
            }

            // Verify that the task creation was called with timezone-converted UTC dates
            expect(mockTaskCreate).toHaveBeenCalledWith({
              data: expect.objectContaining({
                description: taskData.description,
                startDate: startDateUTC,
                endDate: endDateUTC,
                progress: 0,
                status: 'NOT_STARTED'
              })
            });

            // Verify that the task retrieval was called correctly
            expect(mockTaskFindUnique).toHaveBeenCalledWith({
              where: { id: taskId }
            });
          }
        ),
        { 
          numRuns: 100,
          verbose: true
        }
      );
    });

    /**
     * Property 2 Extended: Cross-timezone date consistency
     * Validates that the same calendar date is preserved regardless of user timezone
     */
    it('should preserve the same calendar date across different user timezones', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.record({
              year: fc.integer({ min: 2020, max: 2030 }),
              month: fc.integer({ min: 1, max: 12 }),
              day: fc.integer({ min: 1, max: 28 })
            }).map(({ year, month, day }) => {
              const monthStr = month.toString().padStart(2, '0');
              const dayStr = day.toString().padStart(2, '0');
              return `${year}-${monthStr}-${dayStr}`;
            }),
            timezone1: fc.constantFrom('America/New_York', 'Europe/London', 'Asia/Tokyo'),
            timezone2: fc.constantFrom('America/Los_Angeles', 'Europe/Paris', 'Australia/Sydney')
          }),
          async (testData) => {
            const { description, startDate, timezone1, timezone2 } = testData;
            const taskId = 'test-uuid-' + Math.random().toString(36).substr(2, 9);

            // Create task in timezone1
            const requestData = {
              description,
              startDate,
              timezone: timezone1
            };

            const mockCreatedTask = {
              id: taskId,
              description,
              startDate: new Date(`${startDate}T00:00:00.000Z`),
              endDate: null,
              progress: 0,
              status: 'NOT_STARTED',
              createdAt: new Date(),
              updatedAt: new Date()
            };

            mockTaskCreate.mockResolvedValueOnce(mockCreatedTask);

            const createResponse = await request(app)
              .post('/api/tasks')
              .send(requestData);

            expect(createResponse.status).toBe(201);

            // Retrieve task in timezone2 - should show the same calendar date
            mockTaskFindUnique.mockResolvedValueOnce(mockCreatedTask);

            const retrieveResponse = await request(app)
              .get(`/api/tasks/${taskId}`)
              .query({ timezone: timezone2 });

            expect(retrieveResponse.status).toBe(200);

            // The calendar date should be preserved regardless of timezone
            // This is the key property: same date, different timezone = same displayed date
            expect(retrieveResponse.body.startDate).toBe(startDate);
            expect(retrieveResponse.body.description).toBe(description);
          }
        ),
        { 
          numRuns: 100,
          verbose: true
        }
      );
    });
  });
});

describe('GET /api/tasks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default timezone converter mocks
    mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
      // Return YYYY-MM-DD format for date fields
      return utcDate.toISOString().split('T')[0];
    });
  });

  it('should return paginated tasks with default parameters', async () => {
    const mockTasks = [
      {
        id: 'task-1',
        description: 'First task',
        startDate: new Date('2024-01-01'),
        endDate: null,
        progress: 0,
        status: 'NOT_STARTED',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01')
      },
      {
        id: 'task-2',
        description: 'Second task',
        startDate: new Date('2024-01-02'),
        endDate: new Date('2024-01-10'),
        progress: 50,
        status: 'IN_PROGRESS',
        createdAt: new Date('2024-01-02'),
        updatedAt: new Date('2024-01-02')
      }
    ];

    mockTaskFindMany.mockResolvedValueOnce(mockTasks);
    mockTaskCount.mockResolvedValueOnce(2);

    const response = await request(app)
      .get('/api/tasks')
      .expect(200);

    expect(response.body.data).toHaveLength(2);
    expect(response.body.data[0].id).toBe('task-1');
    expect(response.body.data[1].id).toBe('task-2');
    
    // Check pagination metadata
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalCount: 2,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    });

    // Verify Prisma was called with correct parameters
    expect(mockTaskFindMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 10
    });
    expect(mockTaskCount).toHaveBeenCalledWith({
      where: {}
    });
  });

  it('should handle pagination parameters correctly', async () => {
    const mockTasks = [
      {
        id: 'task-3',
        description: 'Third task',
        startDate: new Date('2024-01-03'),
        endDate: null,
        progress: 25,
        status: 'IN_PROGRESS',
        createdAt: new Date('2024-01-03'),
        updatedAt: new Date('2024-01-03')
      }
    ];

    mockTaskFindMany.mockResolvedValueOnce(mockTasks);
    mockTaskCount.mockResolvedValueOnce(15); // Total of 15 tasks

    const response = await request(app)
      .get('/api/tasks?page=2&limit=5')
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    
    // Check pagination metadata for page 2
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 5,
      totalCount: 15,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true
    });

    // Verify Prisma was called with correct skip/take
    expect(mockTaskFindMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: 'desc' },
      skip: 5, // (page 2 - 1) * limit 5
      take: 5
    });
  });

  it('should handle sorting parameters correctly', async () => {
    const mockTasks: any[] = [];
    mockTaskFindMany.mockResolvedValueOnce(mockTasks);
    mockTaskCount.mockResolvedValueOnce(0);

    await request(app)
      .get('/api/tasks?sortBy=startDate&sortOrder=asc')
      .expect(200);

    expect(mockTaskFindMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { startDate: 'asc' },
      skip: 0,
      take: 10
    });
  });

  it('should reject invalid sort parameters', async () => {
    const response = await request(app)
      .get('/api/tasks?sortBy=invalidField')
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toBe('Invalid sort parameters');
  });

  it('should handle database errors gracefully', async () => {
    mockTaskFindMany.mockRejectedValueOnce(new Error('Database connection failed'));

    const response = await request(app)
      .get('/api/tasks')
      .expect(500);

    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).toBe('Failed to fetch tasks');
  });

  it('should filter tasks by status correctly', async () => {
    const mockTasks = [
      {
        id: 'task-1',
        description: 'Completed task',
        startDate: new Date('2024-01-01'),
        endDate: null,
        progress: 100,
        status: 'COMPLETED',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01')
      }
    ];

    mockTaskFindMany.mockResolvedValueOnce(mockTasks);
    mockTaskCount.mockResolvedValueOnce(1);

    const response = await request(app)
      .get('/api/tasks?status=Completed')
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].status).toBe('COMPLETED');
    expect(response.body.pagination.totalCount).toBe(1);

    // Verify Prisma was called with correct status filter
    expect(mockTaskFindMany).toHaveBeenCalledWith({
      where: { status: 'COMPLETED' },
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 10
    });
    expect(mockTaskCount).toHaveBeenCalledWith({
      where: { status: 'COMPLETED' }
    });
  });

  describe('Property 10: Task Display Completeness', () => {
    // Feature: task-tracking, Property 10: Task Display Completeness
    it('should display all required task information', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              id: fc.string({ minLength: 1 }),
              description: fc.string({ minLength: 1, maxLength: 500 }),
              startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
              progress: fc.integer({ min: 0, max: 100 }),
              status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
              createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
            }),
            { minLength: 0, maxLength: 10 }
          ),
          async (mockTasks) => {
            mockTaskFindMany.mockResolvedValueOnce(mockTasks);
            mockTaskCount.mockResolvedValueOnce(mockTasks.length);

            const response = await request(app)
              .get('/api/tasks')
              .expect(200);

            // Verify that each task in the response contains all required information
            response.body.data.forEach((task: any, index: number) => {
              const expectedTask = mockTasks[index];
              
              // Verify all required fields are present
              expect(task.id).toBeDefined();
              expect(task.description).toBeDefined();
              expect(task.startDate).toBeDefined();
              expect(task.progress).toBeDefined();
              expect(task.status).toBeDefined();
              
              // Verify field values match expected data
              expect(task.id).toBe(expectedTask.id);
              expect(task.description).toBe(expectedTask.description);
              expect(task.startDate).toBe(expectedTask.startDate.toISOString());
              expect(task.progress).toBe(expectedTask.progress);
              expect(task.status).toBe(expectedTask.status);
              
              // endDate can be null, but if present should match
              if (expectedTask.endDate) {
                expect(task.endDate).toBe(expectedTask.endDate.toISOString());
              } else {
                expect(task.endDate).toBeNull();
              }
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

describe('GET /api/tasks/:id', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default timezone converter mocks
    mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
      // Return YYYY-MM-DD format for date fields
      return utcDate.toISOString().split('T')[0];
    });
  });

  it('should return a specific task by ID', async () => {
    const mockTask = {
      id: 'test-task-id',
      description: 'Test task',
      startDate: new Date('2024-01-01'),
      endDate: new Date('2024-01-10'),
      progress: 75,
      status: 'IN_PROGRESS',
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-05')
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockTask);

    const response = await request(app)
      .get('/api/tasks/test-task-id')
      .expect(200);

    expect(response.body.id).toBe('test-task-id');
    expect(response.body.description).toBe('Test task');
    expect(response.body.startDate).toBe(mockTask.startDate.toISOString());
    expect(response.body.endDate).toBe(mockTask.endDate.toISOString());
    expect(response.body.progress).toBe(75);
    expect(response.body.status).toBe('IN_PROGRESS');

    // Verify Prisma was called with correct parameters
    expect(mockTaskFindUnique).toHaveBeenCalledWith({
      where: { id: 'test-task-id' }
    });
  });

  it('should return 404 for non-existent task', async () => {
    mockTaskFindUnique.mockResolvedValueOnce(null);

    const response = await request(app)
      .get('/api/tasks/non-existent-id')
      .expect(404);

    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.message).toBe('Task not found');
  });

  it('should handle database errors gracefully', async () => {
    mockTaskFindUnique.mockRejectedValueOnce(new Error('Database connection failed'));

    const response = await request(app)
      .get('/api/tasks/test-task-id')
      .expect(500);

    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).toBe('Failed to fetch task');
  });
});

describe('PUT /api/tasks/:id', () => {
  const mockExistingTask = {
    id: 'test-task-id',
    description: 'Original task',
    startDate: new Date('2024-01-01'),
    endDate: null,
    progress: 0,
    status: 'NOT_STARTED',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01')
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default timezone converter mocks
    mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
      // For the property test, we need to preserve the calendar date
      // The key insight is that if a user selected "2020-01-01" in their timezone,
      // when we retrieve it for editing, it should still show "2020-01-01"
      // regardless of how it's stored in UTC
      
      // This mock simulates the correct behavior: preserve the intended calendar date
      // In a real implementation, this would use proper timezone conversion
      // but for the test, we simulate the expected behavior
      return utcDate.toISOString().split('T')[0];
    });
    
    mockSafeLocalDateToUTCWithDST.mockImplementation((localDate: string, timezone: string) => {
      // Convert YYYY-MM-DD to UTC date, preserving the calendar date
      // Use noon UTC to avoid DST edge cases in the mock
      return new Date(`${localDate}T12:00:00.000Z`);
    });
    
    mockValidateDateRangeWithEdgeCases.mockReturnValue({
      isValid: true,
      errors: [],
      warnings: [],
      correctedStartDate: null,
      correctedEndDate: null
    });
  });

  describe('Property 3: Edit Form Date Accuracy', () => {
    /**
     * Property 3: Edit Form Date Accuracy
     * Validates: Requirements 1.4
     * 
     * For any existing task, when opened for editing, the date picker should show 
     * the same date that was originally selected by the user.
     */
    it('should preserve original user-selected dates when updating tasks with timezone conversion', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate existing task with original dates
          fc.record({
            id: fc.uuid(),
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            originalStartDate: fc.record({
              year: fc.integer({ min: 2020, max: 2030 }),
              month: fc.integer({ min: 1, max: 12 }),
              day: fc.integer({ min: 1, max: 28 }) // Use 28 to avoid leap year issues
            }).map(({ year, month, day }) => {
              const monthStr = month.toString().padStart(2, '0');
              const dayStr = day.toString().padStart(2, '0');
              return `${year}-${monthStr}-${dayStr}`;
            }),
            originalEndDate: fc.option(
              fc.record({
                year: fc.integer({ min: 2020, max: 2030 }),
                month: fc.integer({ min: 1, max: 12 }),
                day: fc.integer({ min: 1, max: 28 })
              }).map(({ year, month, day }) => {
                const monthStr = month.toString().padStart(2, '0');
                const dayStr = day.toString().padStart(2, '0');
                return `${year}-${monthStr}-${dayStr}`;
              })
            ),
            progress: fc.integer({ min: 0, max: 100 }),
            status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
            createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') }),
            updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') }),
            originalTimezone: fc.constantFrom(
              'UTC',
              'America/New_York',
              'America/Los_Angeles',
              'America/Chicago',
              'Europe/London',
              'Europe/Paris',
              'Europe/Berlin',
              'Asia/Tokyo',
              'Asia/Shanghai',
              'Australia/Sydney'
            )
          }),
          // Generate update data (may include new dates or other fields)
          fc.record({
            description: fc.option(fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0), { nil: undefined }),
            newStartDate: fc.option(
              fc.record({
                year: fc.integer({ min: 2020, max: 2030 }),
                month: fc.integer({ min: 1, max: 12 }),
                day: fc.integer({ min: 1, max: 28 })
              }).map(({ year, month, day }) => {
                const monthStr = month.toString().padStart(2, '0');
                const dayStr = day.toString().padStart(2, '0');
                return `${year}-${monthStr}-${dayStr}`;
              }),
              { nil: undefined }
            ),
            newEndDate: fc.option(
              fc.record({
                year: fc.integer({ min: 2020, max: 2030 }),
                month: fc.integer({ min: 1, max: 12 }),
                day: fc.integer({ min: 1, max: 28 })
              }).map(({ year, month, day }) => {
                const monthStr = month.toString().padStart(2, '0');
                const dayStr = day.toString().padStart(2, '0');
                return `${year}-${monthStr}-${dayStr}`;
              }),
              { nil: undefined }
            ),
            progress: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
            status: fc.option(fc.constantFrom('Not Started', 'In Progress', 'Completed', 'On Hold'), { nil: undefined }),
            editingTimezone: fc.constantFrom(
              'UTC',
              'America/New_York',
              'America/Los_Angeles',
              'America/Chicago',
              'Europe/London',
              'Europe/Paris',
              'Europe/Berlin',
              'Asia/Tokyo',
              'Asia/Shanghai',
              'Australia/Sydney'
            )
          }).filter(data => {
            // Ensure at least one field is defined for a valid update
            return Object.entries(data).some(([key, value]) => value !== undefined);
          }),
          async (existingTaskData, updateData) => {
            // Ensure endDate is after startDate if both are provided
            if (existingTaskData.originalEndDate && existingTaskData.originalEndDate <= existingTaskData.originalStartDate) {
              return; // Skip invalid date combinations
            }
            
            // Validate new date constraints if both dates are being updated
            if (updateData.newStartDate && updateData.newEndDate) {
              if (updateData.newEndDate <= updateData.newStartDate) {
                return; // Skip invalid date combinations
              }
            }

            // Create the existing task with UTC dates (simulating how it would be stored)
            // Use noon UTC to avoid timezone conversion issues in the mock
            const existingTask = {
              id: existingTaskData.id,
              description: existingTaskData.description,
              // Convert original dates to UTC for storage (simulating original creation)
              // Use noon UTC to avoid DST and timezone offset issues
              startDate: new Date(`${existingTaskData.originalStartDate}T12:00:00.000Z`),
              endDate: existingTaskData.originalEndDate ? new Date(`${existingTaskData.originalEndDate}T12:00:00.000Z`) : null,
              progress: existingTaskData.progress,
              status: existingTaskData.status,
              createdAt: existingTaskData.createdAt,
              updatedAt: existingTaskData.updatedAt
            };

            // Setup timezone converter mocks for this specific test case
            // The key insight: when retrieving for editing, we should get back the original calendar date
            mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
              // For dates stored at noon UTC, return the calendar date
              // This simulates proper timezone conversion that preserves the user's intended date
              const utcDateString = utcDate.toISOString();
              
              // If this is the start date, return the original start date
              if (utcDateString === existingTask.startDate.toISOString()) {
                return existingTaskData.originalStartDate;
              }
              
              // If this is the end date, return the original end date
              if (existingTask.endDate && utcDateString === existingTask.endDate.toISOString()) {
                return existingTaskData.originalEndDate;
              }
              
              // For any new dates being updated, return the calendar date
              if (updateData.newStartDate && utcDateString === new Date(`${updateData.newStartDate}T12:00:00.000Z`).toISOString()) {
                return updateData.newStartDate;
              }
              
              if (updateData.newEndDate && utcDateString === new Date(`${updateData.newEndDate}T12:00:00.000Z`).toISOString()) {
                return updateData.newEndDate;
              }
              
              // Fallback: extract calendar date from UTC
              return utcDate.toISOString().split('T')[0];
            });

            // Step 1: Simulate loading task for editing (GET request with timezone)
            // This should return dates in the user's timezone for the edit form
            mockTaskFindUnique.mockResolvedValueOnce(existingTask);

            const loadForEditResponse = await request(app)
              .get(`/api/tasks/${existingTask.id}`)
              .query({ timezone: updateData.editingTimezone });

            expect(loadForEditResponse.status).toBe(200);

            // CRITICAL: The dates returned for editing should be in the user's timezone
            // For this test, we're focusing on the property that dates should be preserved
            // In a real scenario, these would be converted by TimezoneConverter.utcToLocalDate
            const editFormStartDate = loadForEditResponse.body.startDate;
            const editFormEndDate = loadForEditResponse.body.endDate;

            // Step 2: Prepare update request with potentially new dates
            const updateRequestData: any = {};
            
            if (updateData.description !== undefined) {
              updateRequestData.description = updateData.description;
            }
            if (updateData.newStartDate !== undefined) {
              updateRequestData.startDate = updateData.newStartDate;
            }
            if (updateData.newEndDate !== undefined) {
              updateRequestData.endDate = updateData.newEndDate;
            }
            if (updateData.progress !== undefined) {
              updateRequestData.progress = updateData.progress;
            }
            if (updateData.status !== undefined) {
              updateRequestData.status = updateData.status;
            }
            
            // Always include timezone when updating dates
            if (updateData.newStartDate !== undefined || updateData.newEndDate !== undefined) {
              updateRequestData.timezone = updateData.editingTimezone;
            }

            // Skip if no valid update data
            if (Object.keys(updateRequestData).length === 0) {
              return;
            }

            // Prepare expected updated task
            const expectedUpdatedTask = {
              ...existingTask,
              updatedAt: new Date()
            };

            // Apply updates to expected result
            if (updateData.description !== undefined) {
              expectedUpdatedTask.description = updateData.description;
            }
            if (updateData.newStartDate !== undefined) {
              expectedUpdatedTask.startDate = new Date(`${updateData.newStartDate}T12:00:00.000Z`); // Use noon UTC to match existing task format
            }
            if (updateData.newEndDate !== undefined) {
              expectedUpdatedTask.endDate = new Date(`${updateData.newEndDate}T12:00:00.000Z`);
            }
            if (updateData.progress !== undefined) {
              expectedUpdatedTask.progress = updateData.progress;
              // Apply automatic status management rules
              if (updateData.progress === 100) {
                expectedUpdatedTask.status = 'COMPLETED' as any;
              } else if (updateData.progress > 0 && updateData.progress < 100 && existingTask.status === 'NOT_STARTED') {
                expectedUpdatedTask.status = 'IN_PROGRESS' as any;
              }
            }
            if (updateData.status !== undefined) {
              // Convert API status to Prisma enum
              const statusMapping: Record<string, string> = {
                'Not Started': 'NOT_STARTED',
                'In Progress': 'IN_PROGRESS',
                'Completed': 'COMPLETED',
                'On Hold': 'ON_HOLD'
              };
              expectedUpdatedTask.status = statusMapping[updateData.status] as any;
            }

            // Step 3: Perform the update
            mockTaskFindUnique.mockResolvedValueOnce(existingTask);
            mockTaskUpdate.mockResolvedValueOnce(expectedUpdatedTask);

            const updateResponse = await request(app)
              .put(`/api/tasks/${existingTask.id}`)
              .send(updateRequestData);

            expect(updateResponse.status).toBe(200);

            // Step 4: Load the task again for editing to verify date preservation
            // This is the key test: dates should be preserved correctly for editing
            mockTaskFindUnique.mockResolvedValueOnce(expectedUpdatedTask);

            const reloadForEditResponse = await request(app)
              .get(`/api/tasks/${existingTask.id}`)
              .query({ timezone: updateData.editingTimezone });

            expect(reloadForEditResponse.status).toBe(200);

            // CRITICAL PROPERTY: Edit Form Date Accuracy
            // If dates were not updated, they should show the same values as before the update
            if (updateData.newStartDate === undefined) {
              // Start date was not updated, so it should show the same value as in the original edit form
              // This tests that the original user-selected date is preserved through the update cycle
              expect(reloadForEditResponse.body.startDate).toBe(editFormStartDate);
            } else {
              // Start date was updated, so it should show the new date in the user's timezone
              // For the mock, we expect the new date that was sent
              expect(reloadForEditResponse.body.startDate).toBe(updateData.newStartDate);
            }

            if (updateData.newEndDate === undefined) {
              // End date was not updated, so it should show the same value as before
              expect(reloadForEditResponse.body.endDate).toBe(editFormEndDate);
            } else {
              // End date was updated, so it should show the new date
              expect(reloadForEditResponse.body.endDate).toBe(updateData.newEndDate);
            }

            // Verify other fields were updated correctly
            if (updateData.description !== undefined) {
              expect(reloadForEditResponse.body.description).toBe(updateData.description);
            } else {
              expect(reloadForEditResponse.body.description).toBe(existingTaskData.description);
            }

            if (updateData.progress !== undefined) {
              expect(reloadForEditResponse.body.progress).toBe(updateData.progress);
            } else {
              expect(reloadForEditResponse.body.progress).toBe(existingTaskData.progress);
            }

            // Verify task ID remains unchanged
            expect(reloadForEditResponse.body.id).toBe(existingTask.id);
          }
        ),
        { 
          numRuns: 100,
          verbose: true
        }
      );
    });
  });

  describe('Property 3: Task Update Persistence', () => {
    // Feature: task-tracking, Property 3: Task Update Persistence
    it('should persist all changes and make updated task retrievable with new values', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate existing task data
          fc.record({
            id: fc.uuid(),
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') }),
            endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
            progress: fc.integer({ min: 0, max: 100 }),
            status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
            createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') }),
            updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') })
          }),
          // Generate valid update data
          fc.record({
            description: fc.option(fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0), { nil: undefined }),
            startDate: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') }).map(d => d.toISOString()), { nil: undefined }),
            endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') }).map(d => d.toISOString()), { nil: undefined }),
            progress: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
            status: fc.option(fc.constantFrom('Not Started', 'In Progress', 'Completed', 'On Hold'), { nil: undefined })
          }).filter(data => {
            // Ensure at least one field is defined for a valid update
            return Object.entries(data).some(([key, value]) => value !== undefined);
          }),
          async (existingTask, updateData) => {
            // Validate date constraints if both dates are being updated
            if (updateData.startDate && updateData.endDate) {
              const startDate = new Date(updateData.startDate);
              const endDate = new Date(updateData.endDate);
              if (endDate <= startDate) {
                return; // Skip invalid date combinations
              }
            }
            
            // Validate mixed date updates (one new, one existing)
            if (updateData.startDate && !updateData.endDate && existingTask.endDate) {
              const newStartDate = new Date(updateData.startDate);
              if (existingTask.endDate <= newStartDate) {
                return; // Skip if new start date would be after existing end date
              }
            }
            
            if (updateData.endDate && !updateData.startDate) {
              const newEndDate = new Date(updateData.endDate);
              if (newEndDate <= existingTask.startDate) {
                return; // Skip if new end date would be before existing start date
              }
            }

            // Prepare the expected updated task
            const expectedUpdatedTask = {
              ...existingTask,
              updatedAt: new Date()
            };

            // Apply updates to expected result
            if (updateData.description !== undefined) {
              expectedUpdatedTask.description = updateData.description;
            }
            if (updateData.startDate !== undefined) {
              expectedUpdatedTask.startDate = new Date(updateData.startDate);
            }
            if (updateData.endDate !== undefined) {
              expectedUpdatedTask.endDate = new Date(updateData.endDate);
            }
            if (updateData.progress !== undefined) {
              expectedUpdatedTask.progress = updateData.progress;
            }
            if (updateData.status !== undefined) {
              // Convert API status to Prisma enum
              const statusMapping: Record<string, string> = {
                'Not Started': 'NOT_STARTED',
                'In Progress': 'IN_PROGRESS',
                'Completed': 'COMPLETED',
                'On Hold': 'ON_HOLD'
              };
              expectedUpdatedTask.status = statusMapping[updateData.status] as any;
            }

            // Apply automatic status management rules
            if (updateData.progress !== undefined) {
              if (updateData.progress === 100) {
                expectedUpdatedTask.status = 'COMPLETED' as any;
              } else if (updateData.progress > 0 && updateData.progress < 100 && existingTask.status === 'NOT_STARTED') {
                expectedUpdatedTask.status = 'IN_PROGRESS' as any;
              }
            }

            // Manual status override if both progress and status provided
            if (updateData.status !== undefined && updateData.progress !== undefined) {
              const statusMapping: Record<string, string> = {
                'Not Started': 'NOT_STARTED',
                'In Progress': 'IN_PROGRESS',
                'Completed': 'COMPLETED',
                'On Hold': 'ON_HOLD'
              };
              expectedUpdatedTask.status = statusMapping[updateData.status] as any;
            }

            // Mock the database calls
            mockTaskFindUnique.mockResolvedValueOnce(existingTask);
            mockTaskUpdate.mockResolvedValueOnce(expectedUpdatedTask);
            
            // For the retrieval test, mock the findUnique call again
            mockTaskFindUnique.mockResolvedValueOnce(expectedUpdatedTask);

            // Filter out undefined values from update data for the request
            const requestData = Object.fromEntries(
              Object.entries(updateData).filter(([_, value]) => value !== undefined)
            );

            // Perform the update
            const updateResponse = await request(app)
              .put(`/api/tasks/${existingTask.id}`)
              .send(requestData);

            // Verify the update was successful
            expect(updateResponse.status).toBe(200);

            // Verify all provided fields were updated in the response
            if (updateData.description !== undefined) {
              expect(updateResponse.body.description).toBe(updateData.description);
            }
            if (updateData.startDate !== undefined) {
              expect(updateResponse.body.startDate).toBe(new Date(updateData.startDate).toISOString());
            }
            if (updateData.endDate !== undefined) {
              expect(updateResponse.body.endDate).toBe(new Date(updateData.endDate).toISOString());
            }
            if (updateData.progress !== undefined) {
              expect(updateResponse.body.progress).toBe(updateData.progress);
            }

            // Verify the task can be retrieved with the new values
            const retrievalResponse = await request(app)
              .get(`/api/tasks/${existingTask.id}`);

            expect(retrievalResponse.status).toBe(200);

            // Verify persistence: retrieved task should have the updated values
            if (updateData.description !== undefined) {
              expect(retrievalResponse.body.description).toBe(updateData.description);
            }
            if (updateData.startDate !== undefined) {
              expect(retrievalResponse.body.startDate).toBe(new Date(updateData.startDate).toISOString());
            }
            if (updateData.endDate !== undefined) {
              expect(retrievalResponse.body.endDate).toBe(new Date(updateData.endDate).toISOString());
            }
            if (updateData.progress !== undefined) {
              expect(retrievalResponse.body.progress).toBe(updateData.progress);
            }

            // Verify that unchanged fields remain the same
            if (updateData.description === undefined) {
              expect(retrievalResponse.body.description).toBe(existingTask.description);
            }
            if (updateData.progress === undefined) {
              expect(retrievalResponse.body.progress).toBe(existingTask.progress);
            }

            // Verify the task ID remains unchanged
            expect(retrievalResponse.body.id).toBe(existingTask.id);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  it('should return 404 for non-existent task', async () => {
    mockTaskFindUnique.mockResolvedValueOnce(null);

    const response = await request(app)
      .put('/api/tasks/non-existent-id')
      .send({ description: 'Updated task' })
      .expect(404);

    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('should update task with valid data', async () => {
    const updateData = {
      description: 'Updated task description',
      progress: 50
    };

    const updatedTask = {
      ...mockExistingTask,
      ...updateData,
      status: 'IN_PROGRESS', // Should auto-update when progress > 0
      updatedAt: new Date()
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskUpdate.mockResolvedValueOnce(updatedTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(200);

    expect(response.body.description).toBe(updateData.description);
    expect(response.body.progress).toBe(updateData.progress);
    expect(response.body.status).toBe('IN_PROGRESS');
  });

  it('should automatically set status to COMPLETED when progress is 100%', async () => {
    const updateData = { progress: 100 };

    const updatedTask = {
      ...mockExistingTask,
      progress: 100,
      status: 'COMPLETED',
      updatedAt: new Date()
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskUpdate.mockResolvedValueOnce(updatedTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(200);

    expect(response.body.progress).toBe(100);
    expect(response.body.status).toBe('COMPLETED');
  });

  it('should set status to IN_PROGRESS when progress > 0 and current status is NOT_STARTED', async () => {
    const updateData = { progress: 25 };

    const updatedTask = {
      ...mockExistingTask,
      progress: 25,
      status: 'IN_PROGRESS',
      updatedAt: new Date()
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskUpdate.mockResolvedValueOnce(updatedTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(200);

    expect(response.body.progress).toBe(25);
    expect(response.body.status).toBe('IN_PROGRESS');
  });

  it('should allow manual status override when both progress and status are provided', async () => {
    const updateData = { 
      progress: 50,
      status: 'On Hold' // Use the API enum value, not the Prisma enum value
    };

    const updatedTask = {
      ...mockExistingTask,
      progress: 50,
      status: 'ON_HOLD', // Prisma returns the database enum value
      updatedAt: new Date()
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskUpdate.mockResolvedValueOnce(updatedTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(200);

    expect(response.body.progress).toBe(50);
    expect(response.body.status).toBe('ON_HOLD');
  });

  describe('Property 4: Automatic Status Updates', () => {
    // Feature: task-tracking, Property 4: Automatic Status Updates
    it('should automatically update status based on progress changes', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate existing task data with various initial states
          fc.record({
            id: fc.uuid(),
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') }),
            endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
            progress: fc.integer({ min: 0, max: 100 }),
            status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
            createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') }),
            updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') })
          }),
          // Generate progress update values
          fc.integer({ min: 0, max: 100 }),
          async (existingTask, newProgress) => {
            // Prepare the expected updated task
            const expectedUpdatedTask = {
              ...existingTask,
              progress: newProgress,
              updatedAt: new Date()
            };

            // Apply automatic status management rules
            if (newProgress === 100) {
              // When progress is set to 100%, status should automatically become "Completed"
              expectedUpdatedTask.status = 'COMPLETED';
            } else if (newProgress > 0 && newProgress < 100 && existingTask.status === 'NOT_STARTED') {
              // When progress is between 1-99% and current status is "Not Started", status should become "In Progress"
              expectedUpdatedTask.status = 'IN_PROGRESS';
            } else {
              // For all other cases, status should remain unchanged
              expectedUpdatedTask.status = existingTask.status;
            }

            // Mock the database calls
            mockTaskFindUnique.mockResolvedValueOnce(existingTask);
            mockTaskUpdate.mockResolvedValueOnce(expectedUpdatedTask);

            // Perform the update with only progress change
            const updateData = { progress: newProgress };
            const response = await request(app)
              .put(`/api/tasks/${existingTask.id}`)
              .send(updateData);

            // Verify the update was successful
            expect(response.status).toBe(200);

            // Verify the progress was updated
            expect(response.body.progress).toBe(newProgress);

            // Verify automatic status updates based on the rules
            if (newProgress === 100) {
              // Progress 100% should automatically set status to "Completed"
              expect(response.body.status).toBe('COMPLETED');
            } else if (newProgress > 0 && newProgress < 100 && existingTask.status === 'NOT_STARTED') {
              // Progress 1-99% with "Not Started" should set status to "In Progress"
              expect(response.body.status).toBe('IN_PROGRESS');
            } else {
              // All other cases should preserve the existing status
              expect(response.body.status).toBe(existingTask.status);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  it('should reject update with end date before start date', async () => {
    const updateData = {
      startDate: '2024-01-15T00:00:00.000Z',
      endDate: '2024-01-01T00:00:00.000Z'
    };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(400);

    expect(response.body.error.code).toBe('INVALID_DATE_RANGE');
  });

  it('should reject update with invalid progress value', async () => {
    const updateData = { progress: 150 }; // Invalid: > 100

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('should reject update with invalid status value', async () => {
    const updateData = { status: 'INVALID_STATUS' };

    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);

    const response = await request(app)
      .put('/api/tasks/test-task-id')
      .send(updateData)
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/tasks/search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default timezone converter mocks
    mockUtcToLocalDate.mockImplementation((utcDate: Date, timezone: string) => {
      // Return YYYY-MM-DD format for date fields
      return utcDate.toISOString().split('T')[0];
    });
    
    mockSafeLocalDateToUTCWithDST.mockImplementation((localDate: string, timezone: string) => {
      // Convert YYYY-MM-DD to UTC date
      return new Date(`${localDate}T12:00:00.000Z`);
    });
  });

  describe('Property 6: Search by Description', () => {
    // Feature: task-tracking, Property 6: Search by Description
    it('should return only tasks whose descriptions contain the search text (case-insensitive)', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate a set of tasks with various descriptions
          fc.array(
            fc.record({
              id: fc.uuid(),
              description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
              startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
              progress: fc.integer({ min: 0, max: 100 }),
              status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
              createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
            }),
            { minLength: 0, maxLength: 20 }
          ),
          // Generate a search query that might be found in some descriptions
          fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
          async (allTasks, searchQuery) => {
            // Filter tasks that should match the search query (case-insensitive)
            const expectedMatches = allTasks.filter(task => 
              task.description.toLowerCase().includes(searchQuery.toLowerCase())
            );

            // Mock the database calls
            mockTaskFindMany.mockResolvedValueOnce(expectedMatches);
            mockTaskCount.mockResolvedValueOnce(expectedMatches.length);

            // Perform the search
            const response = await request(app)
              .get('/api/tasks/search')
              .query({ query: searchQuery })
              .expect(200);

            // Verify that all returned tasks contain the search text in their description
            response.body.data.forEach((task: any) => {
              expect(task.description.toLowerCase()).toContain(searchQuery.toLowerCase());
            });

            // Verify that the number of results matches our expectation
            expect(response.body.data).toHaveLength(expectedMatches.length);

            // Verify pagination metadata
            expect(response.body.pagination.totalCount).toBe(expectedMatches.length);

            // Verify that the database was called with the correct search parameters
            expect(mockTaskFindMany).toHaveBeenCalledWith({
              where: {
                description: {
                  contains: searchQuery,
                  mode: 'insensitive'
                }
              },
              orderBy: { createdAt: 'desc' },
              skip: 0,
              take: 10
            });

            expect(mockTaskCount).toHaveBeenCalledWith({
              where: {
                description: {
                  contains: searchQuery,
                  mode: 'insensitive'
                }
              }
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  it('should return empty results when no tasks match search query', async () => {
    const searchQuery = 'nonexistent-search-term';
    
    mockTaskFindMany.mockResolvedValueOnce([]);
    mockTaskCount.mockResolvedValueOnce(0);

    const response = await request(app)
      .get('/api/tasks/search')
      .query({ query: searchQuery })
      .expect(200);

    expect(response.body.data).toHaveLength(0);
    expect(response.body.pagination.totalCount).toBe(0);
  });

  it('should handle empty search query', async () => {
    const mockTasks = [
      {
        id: 'task-1',
        description: 'First task',
        startDate: new Date('2024-01-01'),
        endDate: null,
        progress: 0,
        status: 'NOT_STARTED',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01')
      }
    ];

    mockTaskFindMany.mockResolvedValueOnce(mockTasks);
    mockTaskCount.mockResolvedValueOnce(1);

    const response = await request(app)
      .get('/api/tasks/search')
      .query({ query: '' })
      .expect(200);

    // Empty query should return all tasks
    expect(response.body.data).toHaveLength(1);
  });

  describe('Property 7: Search by Status', () => {
    // Feature: task-tracking, Property 7: Search by Status
    it('should return only tasks with the specified status', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate a set of tasks with various statuses
          fc.array(
            fc.record({
              id: fc.uuid(),
              description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
              startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
              progress: fc.integer({ min: 0, max: 100 }),
              status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
              createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
            }),
            { minLength: 0, maxLength: 20 }
          ),
          // Generate a status to filter by
          fc.constantFrom('Not Started', 'In Progress', 'Completed', 'On Hold'),
          async (allTasks, filterStatus) => {
            // Convert API status to Prisma enum for filtering
            const statusMapping: Record<string, string> = {
              'Not Started': 'NOT_STARTED',
              'In Progress': 'IN_PROGRESS',
              'Completed': 'COMPLETED',
              'On Hold': 'ON_HOLD'
            };
            const prismaStatus = statusMapping[filterStatus];

            // Filter tasks that should match the status filter
            const expectedMatches = allTasks.filter(task => task.status === prismaStatus);

            // Mock the database calls
            mockTaskFindMany.mockResolvedValueOnce(expectedMatches);
            mockTaskCount.mockResolvedValueOnce(expectedMatches.length);

            // Perform the search with status filter
            const response = await request(app)
              .get('/api/tasks/search')
              .query({ status: filterStatus })
              .expect(200);

            // Verify that all returned tasks have the specified status
            response.body.data.forEach((task: any) => {
              expect(task.status).toBe(prismaStatus);
            });

            // Verify that the number of results matches our expectation
            expect(response.body.data).toHaveLength(expectedMatches.length);

            // Verify pagination metadata
            expect(response.body.pagination.totalCount).toBe(expectedMatches.length);

            // Verify that the database was called with the correct status filter
            expect(mockTaskFindMany).toHaveBeenCalledWith({
              where: {
                status: prismaStatus
              },
              orderBy: { createdAt: 'desc' },
              skip: 0,
              take: 10
            });

            expect(mockTaskCount).toHaveBeenCalledWith({
              where: {
                status: prismaStatus
              }
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Property 8: Search by Date Range', () => {
    // Feature: task-tracking, Property 8: Search by Date Range
    it('should return only tasks whose start date or end date falls within the specified range', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate a set of tasks with various dates
          fc.array(
            fc.record({
              id: fc.uuid(),
              description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
              startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
              progress: fc.integer({ min: 0, max: 100 }),
              status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
              createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
              updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
            }),
            { minLength: 0, maxLength: 20 }
          ),
          // Generate date range parameters
          fc.record({
            startDateFrom: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') })),
            startDateTo: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
            endDateFrom: fc.option(fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') })),
            endDateTo: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') }))
          }).filter(dateRange => {
            // Ensure at least one date filter is provided
            return !!(dateRange.startDateFrom || dateRange.startDateTo || dateRange.endDateFrom || dateRange.endDateTo);
          }).filter(dateRange => {
            // Ensure valid date ranges (from <= to)
            if (dateRange.startDateFrom && dateRange.startDateTo && dateRange.startDateFrom > dateRange.startDateTo) {
              return false;
            }
            if (dateRange.endDateFrom && dateRange.endDateTo && dateRange.endDateFrom > dateRange.endDateTo) {
              return false;
            }
            return true;
          }),
          async (allTasks, dateRange) => {
            // Filter tasks that should match the date range criteria
            const expectedMatches = allTasks.filter(task => {
              let matchesStartDateRange = true;
              let matchesEndDateRange = true;

              // Check start date range filtering
              if (dateRange.startDateFrom || dateRange.startDateTo) {
                matchesStartDateRange = false;
                if (dateRange.startDateFrom && dateRange.startDateTo) {
                  // Both bounds specified
                  matchesStartDateRange = task.startDate >= dateRange.startDateFrom && task.startDate <= dateRange.startDateTo;
                } else if (dateRange.startDateFrom) {
                  // Only lower bound
                  matchesStartDateRange = task.startDate >= dateRange.startDateFrom;
                } else if (dateRange.startDateTo) {
                  // Only upper bound
                  matchesStartDateRange = task.startDate <= dateRange.startDateTo;
                }
              }

              // Check end date range filtering
              if (dateRange.endDateFrom || dateRange.endDateTo) {
                matchesEndDateRange = false;
                if (task.endDate) {
                  if (dateRange.endDateFrom && dateRange.endDateTo) {
                    // Both bounds specified
                    matchesEndDateRange = task.endDate >= dateRange.endDateFrom && task.endDate <= dateRange.endDateTo;
                  } else if (dateRange.endDateFrom) {
                    // Only lower bound
                    matchesEndDateRange = task.endDate >= dateRange.endDateFrom;
                  } else if (dateRange.endDateTo) {
                    // Only upper bound
                    matchesEndDateRange = task.endDate <= dateRange.endDateTo;
                  }
                }
                // Tasks with null endDate don't match end date filters
              }

              return matchesStartDateRange && matchesEndDateRange;
            });

            // Mock the database calls
            mockTaskFindMany.mockResolvedValueOnce(expectedMatches);
            mockTaskCount.mockResolvedValueOnce(expectedMatches.length);

            // Build query parameters
            const queryParams: any = {};
            if (dateRange.startDateFrom) {
              queryParams.startDateFrom = dateRange.startDateFrom.toISOString();
            }
            if (dateRange.startDateTo) {
              queryParams.startDateTo = dateRange.startDateTo.toISOString();
            }
            if (dateRange.endDateFrom) {
              queryParams.endDateFrom = dateRange.endDateFrom.toISOString();
            }
            if (dateRange.endDateTo) {
              queryParams.endDateTo = dateRange.endDateTo.toISOString();
            }

            // Perform the search with date range filters
            const response = await request(app)
              .get('/api/tasks/search')
              .query(queryParams)
              .expect(200);

            // Verify that all returned tasks fall within the specified date ranges
            response.body.data.forEach((task: any) => {
              const taskStartDate = new Date(task.startDate);
              const taskEndDate = task.endDate ? new Date(task.endDate) : null;

              // Verify start date range constraints
              if (dateRange.startDateFrom) {
                expect(taskStartDate.getTime()).toBeGreaterThanOrEqual(dateRange.startDateFrom.getTime());
              }
              if (dateRange.startDateTo) {
                expect(taskStartDate.getTime()).toBeLessThanOrEqual(dateRange.startDateTo.getTime());
              }

              // Verify end date range constraints
              if (dateRange.endDateFrom || dateRange.endDateTo) {
                // If end date filters are specified, task must have an end date
                expect(taskEndDate).not.toBeNull();
                if (taskEndDate) {
                  if (dateRange.endDateFrom) {
                    expect(taskEndDate.getTime()).toBeGreaterThanOrEqual(dateRange.endDateFrom.getTime());
                  }
                  if (dateRange.endDateTo) {
                    expect(taskEndDate.getTime()).toBeLessThanOrEqual(dateRange.endDateTo.getTime());
                  }
                }
              }
            });

            // Verify that the number of results matches our expectation
            expect(response.body.data).toHaveLength(expectedMatches.length);

            // Verify pagination metadata
            expect(response.body.pagination.totalCount).toBe(expectedMatches.length);

            // Build expected where clause for database verification
            const expectedWhereClause: any = {};
            if (dateRange.startDateFrom || dateRange.startDateTo) {
              expectedWhereClause.startDate = {};
              if (dateRange.startDateFrom) {
                expectedWhereClause.startDate.gte = dateRange.startDateFrom;
              }
              if (dateRange.startDateTo) {
                expectedWhereClause.startDate.lte = dateRange.startDateTo;
              }
            }
            if (dateRange.endDateFrom || dateRange.endDateTo) {
              expectedWhereClause.endDate = {};
              if (dateRange.endDateFrom) {
                expectedWhereClause.endDate.gte = dateRange.endDateFrom;
              }
              if (dateRange.endDateTo) {
                expectedWhereClause.endDate.lte = dateRange.endDateTo;
              }
            }

            // Verify that the database was called with the correct date range filters
            expect(mockTaskFindMany).toHaveBeenCalledWith({
              where: expectedWhereClause,
              orderBy: { createdAt: 'desc' },
              skip: 0,
              take: 10
            });

            expect(mockTaskCount).toHaveBeenCalledWith({
              where: expectedWhereClause
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  it('should handle database errors gracefully', async () => {
    mockTaskFindMany.mockRejectedValueOnce(new Error('Database connection failed'));

    const response = await request(app)
      .get('/api/tasks/search')
      .query({ query: 'test' })
      .expect(500);

    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).toBe('Failed to search tasks');
  });
});

describe('Property 9: Data Persistence Round Trip', () => {
  // Feature: task-tracking, Property 9: Data Persistence Round Trip
  describe('Data Persistence Round Trip', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should immediately persist changes and make them retrievable in subsequent operations', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate operation type and corresponding data
          fc.oneof(
            // Create operation
            fc.record({
              operation: fc.constant('create' as const),
              data: fc.record({
                description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
                startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map(d => d.toISOString()),
                endDate: fc.option(
                  fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') }).map(d => d.toISOString())
                )
              })
            }),
            // Update operation
            fc.record({
              operation: fc.constant('update' as const),
              existingTask: fc.record({
                id: fc.uuid(),
                description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
                startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2029-12-31') }),
                endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
                progress: fc.integer({ min: 0, max: 100 }),
                status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
                createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') }),
                updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-01-01') })
              }),
              data: fc.record({
                description: fc.option(fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0), { nil: undefined }),
                progress: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
                status: fc.option(fc.constantFrom('Not Started', 'In Progress', 'Completed', 'On Hold'), { nil: undefined })
              }).filter(data => {
                // Ensure at least one field is defined for a valid update
                return Object.entries(data).some(([key, value]) => value !== undefined);
              })
            }),
            // Delete operation
            fc.record({
              operation: fc.constant('delete' as const),
              existingTask: fc.record({
                id: fc.uuid(),
                description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
                startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
                endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
                progress: fc.integer({ min: 0, max: 100 }),
                status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
                createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
                updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
              })
            })
          ),
          async (operationSpec) => {
            if (operationSpec.operation === 'create') {
              // Test CREATE operation persistence
              const createData = operationSpec.data;
              
              // Ensure endDate is after startDate if provided
              if (createData.endDate) {
                const startDate = new Date(createData.startDate);
                const endDate = new Date(createData.endDate);
                if (endDate <= startDate) {
                  return; // Skip invalid date combinations
                }
              }

              // Prepare the request data
              const requestData: any = {
                description: createData.description,
                startDate: createData.startDate
              };
              
              if (createData.endDate) {
                requestData.endDate = createData.endDate;
              }

              // Mock the created task
              const mockCreatedTask = {
                id: 'test-uuid-' + Math.random().toString(36).substr(2, 9),
                description: createData.description,
                startDate: new Date(createData.startDate),
                endDate: createData.endDate ? new Date(createData.endDate) : null,
                progress: 0,
                status: 'NOT_STARTED',
                createdAt: new Date(),
                updatedAt: new Date()
              };

              // Mock database calls for create operation
              mockTaskCreate.mockResolvedValueOnce(mockCreatedTask);
              mockTaskFindUnique.mockResolvedValueOnce(mockCreatedTask);

              // Perform the create operation
              const createResponse = await request(app)
                .post('/api/tasks')
                .send(requestData);

              // Verify creation was successful
              expect(createResponse.status).toBe(201);
              expect(createResponse.body.id).toBeDefined();

              // Immediately verify the task is retrievable (persistence test)
              const retrievalResponse = await request(app)
                .get(`/api/tasks/${createResponse.body.id}`);

              expect(retrievalResponse.status).toBe(200);
              expect(retrievalResponse.body.description).toBe(createData.description);
              expect(retrievalResponse.body.startDate).toBe(mockCreatedTask.startDate.toISOString());
              if (createData.endDate) {
                expect(retrievalResponse.body.endDate).toBe(mockCreatedTask.endDate?.toISOString());
              }
              expect(retrievalResponse.body.progress).toBe(0);
              expect(retrievalResponse.body.status).toBe('NOT_STARTED');

            } else if (operationSpec.operation === 'update') {
              // Test UPDATE operation persistence
              const existingTask = operationSpec.existingTask;
              const updateData = operationSpec.data;

              // Prepare the expected updated task
              const expectedUpdatedTask = {
                ...existingTask,
                updatedAt: new Date()
              };

              // Apply updates to expected result
              if (updateData.description !== undefined) {
                expectedUpdatedTask.description = updateData.description;
              }
              if (updateData.progress !== undefined) {
                expectedUpdatedTask.progress = updateData.progress;
                // Apply automatic status management rules
                if (updateData.progress === 100) {
                  expectedUpdatedTask.status = 'COMPLETED' as any;
                } else if (updateData.progress > 0 && updateData.progress < 100 && existingTask.status === 'NOT_STARTED') {
                  expectedUpdatedTask.status = 'IN_PROGRESS' as any;
                }
              }
              if (updateData.status !== undefined) {
                // Convert API status to Prisma enum and apply manual override
                const statusMapping: Record<string, string> = {
                  'Not Started': 'NOT_STARTED',
                  'In Progress': 'IN_PROGRESS',
                  'Completed': 'COMPLETED',
                  'On Hold': 'ON_HOLD'
                };
                expectedUpdatedTask.status = statusMapping[updateData.status] as any;
              }

              // Mock database calls for update operation
              mockTaskFindUnique.mockResolvedValueOnce(existingTask);
              mockTaskUpdate.mockResolvedValueOnce(expectedUpdatedTask);
              mockTaskFindUnique.mockResolvedValueOnce(expectedUpdatedTask);

              // Filter out undefined values from update data for the request
              const requestData = Object.fromEntries(
                Object.entries(updateData).filter(([_, value]) => value !== undefined)
              );

              // Perform the update operation
              const updateResponse = await request(app)
                .put(`/api/tasks/${existingTask.id}`)
                .send(requestData);

              // Verify update was successful
              expect(updateResponse.status).toBe(200);

              // Immediately verify the task is retrievable with updated values (persistence test)
              const retrievalResponse = await request(app)
                .get(`/api/tasks/${existingTask.id}`);

              expect(retrievalResponse.status).toBe(200);
              expect(retrievalResponse.body.id).toBe(existingTask.id);

              // Verify all updated fields are persisted
              if (updateData.description !== undefined) {
                expect(retrievalResponse.body.description).toBe(updateData.description);
              }
              if (updateData.progress !== undefined) {
                expect(retrievalResponse.body.progress).toBe(updateData.progress);
              }

              // Verify unchanged fields remain the same
              if (updateData.description === undefined) {
                expect(retrievalResponse.body.description).toBe(existingTask.description);
              }
              if (updateData.progress === undefined) {
                expect(retrievalResponse.body.progress).toBe(existingTask.progress);
              }

            } else if (operationSpec.operation === 'delete') {
              // Test DELETE operation persistence
              const existingTask = operationSpec.existingTask;

              // Mock database calls for delete operation
              mockTaskFindUnique.mockResolvedValueOnce(existingTask);
              mockTaskDelete.mockResolvedValueOnce(existingTask);
              mockTaskFindUnique.mockResolvedValueOnce(null);

              // Perform the delete operation
              const deleteResponse = await request(app)
                .delete(`/api/tasks/${existingTask.id}`);

              // Verify deletion was successful
              expect(deleteResponse.status).toBe(204);

              // Immediately verify the task is no longer retrievable (persistence test)
              const retrievalResponse = await request(app)
                .get(`/api/tasks/${existingTask.id}`);

              expect(retrievalResponse.status).toBe(404);
              expect(retrievalResponse.body.error.code).toBe('NOT_FOUND');
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

describe('DELETE /api/tasks/:id', () => {
  const mockExistingTask = {
    id: 'test-task-id',
    description: 'Task to delete',
    startDate: new Date('2024-01-01'),
    endDate: null,
    progress: 50,
    status: 'IN_PROGRESS',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01')
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return 404 for non-existent task', async () => {
    mockTaskFindUnique.mockResolvedValueOnce(null);

    const response = await request(app)
      .delete('/api/tasks/non-existent-id')
      .expect(404);

    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.message).toBe('Task not found');
  });

  it('should successfully delete existing task', async () => {
    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskDelete.mockResolvedValueOnce(mockExistingTask);

    const response = await request(app)
      .delete('/api/tasks/test-task-id')
      .expect(204);

    // Verify that the delete method was called with correct parameters
    expect(mockTaskDelete).toHaveBeenCalledWith({
      where: { id: 'test-task-id' }
    });

    // 204 No Content should have empty body
    expect(response.body).toEqual({});
  });

  it('should handle database errors during deletion', async () => {
    mockTaskFindUnique.mockResolvedValueOnce(mockExistingTask);
    mockTaskDelete.mockRejectedValueOnce(new Error('Database connection failed'));

    const response = await request(app)
      .delete('/api/tasks/test-task-id')
      .expect(500);

    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).toBe('Failed to delete task');
  });

  describe('Property 5: Task Deletion', () => {
    // Feature: task-tracking, Property 5: Task Deletion
    it('should permanently remove task from system and make it no longer retrievable', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate existing task data
          fc.record({
            id: fc.uuid(),
            description: fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
            startDate: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
            endDate: fc.option(fc.date({ min: new Date('2020-01-02'), max: new Date('2030-12-31') })),
            progress: fc.integer({ min: 0, max: 100 }),
            status: fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'),
            createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
            updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
          }),
          async (existingTask) => {
            // Mock the database calls for deletion
            // First call: check if task exists (should return the task)
            mockTaskFindUnique.mockResolvedValueOnce(existingTask);
            // Second call: perform the deletion (should return the deleted task)
            mockTaskDelete.mockResolvedValueOnce(existingTask);
            // Third call: verify task no longer exists (should return null)
            mockTaskFindUnique.mockResolvedValueOnce(null);

            // Perform the deletion
            const deleteResponse = await request(app)
              .delete(`/api/tasks/${existingTask.id}`);

            // Verify the deletion was successful (204 No Content)
            expect(deleteResponse.status).toBe(204);
            expect(deleteResponse.body).toEqual({});

            // Verify that the delete method was called with correct parameters
            expect(mockTaskDelete).toHaveBeenCalledWith({
              where: { id: existingTask.id }
            });

            // Verify the task is no longer retrievable
            const retrievalResponse = await request(app)
              .get(`/api/tasks/${existingTask.id}`);

            // The task should no longer exist (404 Not Found)
            expect(retrievalResponse.status).toBe(404);
            expect(retrievalResponse.body.error.code).toBe('NOT_FOUND');
            expect(retrievalResponse.body.error.message).toBe('Task not found');

            // Verify that findUnique was called to check for the deleted task
            expect(mockTaskFindUnique).toHaveBeenCalledWith({
              where: { id: existingTask.id }
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});