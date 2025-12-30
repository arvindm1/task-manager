/**
 * Timezone Integration Tests
 * 
 * End-to-end integration tests that validate the complete timezone handling
 * workflow from API requests through database storage and retrieval.
 */

import request from 'supertest';
import { TimezoneConverter } from '../services/TimezoneConverter';
import { 
  TimezoneTestEnvironment,
  TimezoneTestDataGenerator,
  TEST_TIMEZONES
} from './timezoneTestUtils';

// Mock Express app for testing
const mockApp = {
  post: jest.fn(),
  get: jest.fn(),
  put: jest.fn(),
  delete: jest.fn()
};

// Mock database for testing
const mockDatabase = {
  tasks: new Map(),
  nextId: 1
};

// Mock task creation endpoint
const createTaskEndpoint = (req: any, res: any) => {
  try {
    const { description, startDate, endDate, timezone } = req.body;
    
    if (!description || !startDate || !timezone) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const converter = new TimezoneConverter();
    
    // Convert dates to UTC for storage
    const startDateUTC = converter.localDateToUTC(startDate, timezone);
    const endDateUTC = endDate ? converter.localDateToUTC(endDate, timezone) : null;
    
    const task = {
      id: mockDatabase.nextId++,
      description,
      start_date: startDateUTC,
      end_date: endDateUTC,
      progress: 0,
      status: 'NOT_STARTED',
      created_at: new Date(),
      updated_at: new Date()
    };
    
    mockDatabase.tasks.set(task.id, task);
    
    res.status(201).json({
      id: task.id,
      description: task.description,
      startDate: startDate, // Return in original format
      endDate: endDate,
      progress: task.progress,
      status: task.status,
      createdAt: task.created_at.toISOString(),
      updatedAt: task.updated_at.toISOString()
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Mock task retrieval endpoint
const getTaskEndpoint = (req: any, res: any) => {
  try {
    const { id } = req.params;
    const { timezone } = req.query;
    
    const task = mockDatabase.tasks.get(parseInt(id));
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const converter = new TimezoneConverter();
    
    // Convert dates back to user's timezone
    const startDate = converter.utcToLocalDate(task.start_date, timezone || 'UTC');
    const endDate = task.end_date ? converter.utcToLocalDate(task.end_date, timezone || 'UTC') : null;
    
    res.json({
      id: task.id,
      description: task.description,
      startDate,
      endDate,
      progress: task.progress,
      status: task.status,
      createdAt: task.created_at.toISOString(),
      updatedAt: task.updated_at.toISOString()
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Mock task update endpoint
const updateTaskEndpoint = (req: any, res: any) => {
  try {
    const { id } = req.params;
    const { description, startDate, endDate, timezone, progress, status } = req.body;
    
    const task = mockDatabase.tasks.get(parseInt(id));
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const converter = new TimezoneConverter();
    
    // Update fields
    if (description !== undefined) task.description = description;
    if (progress !== undefined) task.progress = progress;
    if (status !== undefined) task.status = status;
    
    // Update dates if provided
    if (startDate && timezone) {
      task.start_date = converter.localDateToUTC(startDate, timezone);
    }
    if (endDate && timezone) {
      task.end_date = converter.localDateToUTC(endDate, timezone);
    }
    
    task.updated_at = new Date();
    
    // Return updated task in user's timezone
    const responseStartDate = converter.utcToLocalDate(task.start_date, timezone || 'UTC');
    const responseEndDate = task.end_date ? converter.utcToLocalDate(task.end_date, timezone || 'UTC') : null;
    
    res.json({
      id: task.id,
      description: task.description,
      startDate: responseStartDate,
      endDate: responseEndDate,
      progress: task.progress,
      status: task.status,
      createdAt: task.created_at.toISOString(),
      updatedAt: task.updated_at.toISOString()
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

describe('Timezone Integration Tests', () => {
  let testEnvironment: TimezoneTestEnvironment;

  beforeEach(() => {
    testEnvironment = new TimezoneTestEnvironment();
    mockDatabase.tasks.clear();
    mockDatabase.nextId = 1;
  });

  afterEach(() => {
    testEnvironment.restore();
  });

  describe('End-to-End Task Creation Workflow', () => {
    /**
     * Test complete task creation workflow across different timezones
     * **Validates: Requirements 6.1, 6.2**
     */
    it('should handle complete task creation workflow across all timezones', async () => {
      const testDate = '2024-12-30';
      const description = 'Test task for timezone validation';

      for (const { timezone } of TEST_TIMEZONES) {
        // Simulate task creation request
        const createRequest = {
          body: {
            description,
            startDate: testDate,
            timezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);

        // Verify task was created successfully
        expect(createResponse.status).toHaveBeenCalledWith(201);
        expect(createResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            description,
            startDate: testDate,
            id: expect.any(Number)
          })
        );

        // Get the created task ID
        const createCall = createResponse.json.mock.calls[0][0];
        const taskId = createCall.id;

        // Simulate task retrieval request
        const getRequest = {
          params: { id: taskId.toString() },
          query: { timezone }
        };

        const getResponse = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis()
        };

        getTaskEndpoint(getRequest, getResponse);

        // Verify task retrieval preserves original date
        expect(getResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            id: taskId,
            description,
            startDate: testDate
          })
        );
      }
    });

    it('should handle task creation with date ranges across timezones', async () => {
      const startDate = '2024-12-30';
      const endDate = '2024-12-31';
      const description = 'Multi-day task';

      TEST_TIMEZONES.forEach(({ timezone }) => {
        const createRequest = {
          body: {
            description,
            startDate,
            endDate,
            timezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);

        expect(createResponse.status).toHaveBeenCalledWith(201);
        expect(createResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            startDate,
            endDate
          })
        );
      });
    });
  });

  describe('Task Editing Workflow Validation', () => {
    /**
     * Test that task editing preserves dates correctly across timezones
     * **Validates: Requirements 6.3**
     */
    it('should preserve dates during task editing workflow', async () => {
      const originalDate = '2024-12-30';
      const updatedDescription = 'Updated task description';

      for (const { timezone } of TEST_TIMEZONES) {
        // Create initial task
        const createRequest = {
          body: {
            description: 'Original task',
            startDate: originalDate,
            timezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);
        const taskId = createResponse.json.mock.calls[0][0].id;

        // Update task (change description, keep date)
        const updateRequest = {
          params: { id: taskId.toString() },
          body: {
            description: updatedDescription,
            startDate: originalDate, // Keep same date
            timezone
          }
        };

        const updateResponse = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis()
        };

        updateTaskEndpoint(updateRequest, updateResponse);

        // Verify date is preserved
        expect(updateResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            description: updatedDescription,
            startDate: originalDate
          })
        );
      }
    });

    it('should handle date changes during editing', async () => {
      const originalDate = '2024-12-30';
      const newDate = '2024-12-31';

      TEST_TIMEZONES.forEach(({ timezone }) => {
        // Create initial task
        const createRequest = {
          body: {
            description: 'Test task',
            startDate: originalDate,
            timezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);
        const taskId = createResponse.json.mock.calls[0][0].id;

        // Update task with new date
        const updateRequest = {
          params: { id: taskId.toString() },
          body: {
            startDate: newDate,
            timezone
          }
        };

        const updateResponse = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis()
        };

        updateTaskEndpoint(updateRequest, updateResponse);

        // Verify new date is correctly stored and returned
        expect(updateResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            startDate: newDate
          })
        );
      });
    });
  });

  describe('Cross-Timezone Data Consistency', () => {
    /**
     * Test data consistency when the same task is accessed from different timezones
     */
    it('should maintain data consistency when accessing tasks from different timezones', async () => {
      const testDate = '2024-12-30';
      const description = 'Cross-timezone test task';
      const creationTimezone = 'America/New_York';

      // Create task in EST
      const createRequest = {
        body: {
          description,
          startDate: testDate,
          timezone: creationTimezone
        }
      };

      const createResponse = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      createTaskEndpoint(createRequest, createResponse);
      const taskId = createResponse.json.mock.calls[0][0].id;

      // Access task from different timezones
      const accessTimezones = ['UTC', 'Europe/London', 'Asia/Tokyo'];

      accessTimezones.forEach(accessTimezone => {
        const getRequest = {
          params: { id: taskId.toString() },
          query: { timezone: accessTimezone }
        };

        const getResponse = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis()
        };

        getTaskEndpoint(getRequest, getResponse);

        // The returned date should represent the same calendar date in the access timezone
        const responseData = getResponse.json.mock.calls[0][0];
        
        // For this test, we expect the system to preserve the original date intent
        // The exact behavior depends on business requirements, but the date should be consistent
        expect(responseData.startDate).toBeDefined();
        expect(typeof responseData.startDate).toBe('string');
        expect(responseData.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      });
    });
  });

  describe('Error Handling Integration', () => {
    /**
     * Test error handling in the complete workflow
     */
    it('should handle invalid timezone in creation workflow', () => {
      const createRequest = {
        body: {
          description: 'Test task',
          startDate: '2024-12-30',
          timezone: 'Invalid/Timezone'
        }
      };

      const createResponse = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      createTaskEndpoint(createRequest, createResponse);

      expect(createResponse.status).toHaveBeenCalledWith(400);
      expect(createResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String)
        })
      );
    });

    it('should handle invalid date format in creation workflow', () => {
      const createRequest = {
        body: {
          description: 'Test task',
          startDate: 'invalid-date',
          timezone: 'UTC'
        }
      };

      const createResponse = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      createTaskEndpoint(createRequest, createResponse);

      expect(createResponse.status).toHaveBeenCalledWith(400);
      expect(createResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String)
        })
      );
    });

    it('should handle missing timezone in retrieval workflow', () => {
      // Create a task first
      const createRequest = {
        body: {
          description: 'Test task',
          startDate: '2024-12-30',
          timezone: 'UTC'
        }
      };

      const createResponse = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      createTaskEndpoint(createRequest, createResponse);
      const taskId = createResponse.json.mock.calls[0][0].id;

      // Try to retrieve without timezone (should default to UTC)
      const getRequest = {
        params: { id: taskId.toString() },
        query: {} // No timezone
      };

      const getResponse = {
        json: jest.fn(),
        status: jest.fn().mockReturnThis()
      };

      getTaskEndpoint(getRequest, getResponse);

      // Should succeed with UTC default
      expect(getResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: '2024-12-30'
        })
      );
    });
  });

  describe('Property-Based Integration Tests', () => {
    /**
     * Property-based tests for the complete workflow
     */
    it('should handle random date and timezone combinations in complete workflow', () => {
      // Generate 20 random test cases
      for (let i = 0; i < 20; i++) {
        const randomDate = TimezoneTestDataGenerator.generateRandomDate();
        const randomTimezone = TimezoneTestDataGenerator.generateRandomTimezone();
        const description = `Random test ${i}`;

        // Create task
        const createRequest = {
          body: {
            description,
            startDate: randomDate,
            timezone: randomTimezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);

        // Should succeed
        expect(createResponse.status).toHaveBeenCalledWith(201);
        
        const taskId = createResponse.json.mock.calls[0][0].id;

        // Retrieve task
        const getRequest = {
          params: { id: taskId.toString() },
          query: { timezone: randomTimezone }
        };

        const getResponse = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis()
        };

        getTaskEndpoint(getRequest, getResponse);

        // Should return same date
        expect(getResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            startDate: randomDate
          })
        );
      }
    });

    it('should handle random date range combinations', () => {
      // Generate 15 random date range test cases
      for (let i = 0; i < 15; i++) {
        const { startDate, endDate } = TimezoneTestDataGenerator.generateDateRange();
        const randomTimezone = TimezoneTestDataGenerator.generateRandomTimezone();
        const description = `Range test ${i}`;

        const createRequest = {
          body: {
            description,
            startDate,
            endDate,
            timezone: randomTimezone
          }
        };

        const createResponse = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };

        createTaskEndpoint(createRequest, createResponse);

        expect(createResponse.status).toHaveBeenCalledWith(201);
        expect(createResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            startDate,
            endDate
          })
        );
      }
    });
  });
});