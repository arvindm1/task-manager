import express from 'express';
import { PrismaClient } from '@prisma/client';
import { CreateTaskSchema, UpdateTaskSchema, SearchTasksSchema, ErrorResponse } from '../types/task';
import { timezoneConverter, TimezoneError } from '../services/TimezoneConverter';

const router = express.Router();
const prisma = new PrismaClient();

/**
 * Helper function to handle timezone-related errors and convert them to appropriate HTTP responses
 */
function handleTimezoneError(error: unknown): { status: number; response: ErrorResponse } {
  if (error instanceof TimezoneError) {
    switch (error.code) {
      case 'INVALID_TIMEZONE':
        return {
          status: 400,
          response: {
            error: {
              message: error.message,
              code: 'INVALID_TIMEZONE',
              details: { timezone: [error.message] }
            }
          }
        };
      case 'INVALID_DATE_FORMAT':
      case 'INVALID_DATE':
        return {
          status: 400,
          response: {
            error: {
              message: error.message,
              code: 'INVALID_DATE',
              details: { date: [error.message] }
            }
          }
        };
      case 'INVALID_DATE_RANGE':
        return {
          status: 400,
          response: {
            error: {
              message: error.message,
              code: 'INVALID_DATE_RANGE',
              details: { dateRange: [error.message] }
            }
          }
        };
      case 'DST_TRANSITION_ERROR':
        return {
          status: 400,
          response: {
            error: {
              message: error.message,
              code: 'DST_TRANSITION_ERROR',
              details: { date: [error.message] }
            }
          }
        };
      case 'CONVERSION_ERROR':
      case 'CONVERSION_FAILED':
        return {
          status: 500,
          response: {
            error: {
              message: 'Date conversion failed. Please try again or contact support.',
              code: 'TIMEZONE_CONVERSION_ERROR'
            }
          }
        };
      case 'FALLBACK_FAILED':
        return {
          status: 500,
          response: {
            error: {
              message: 'Critical date conversion error. Please contact support.',
              code: 'CRITICAL_TIMEZONE_ERROR'
            }
          }
        };
      default:
        return {
          status: 500,
          response: {
            error: {
              message: 'Timezone processing error',
              code: 'TIMEZONE_ERROR'
            }
          }
        };
    }
  }
  
  // Fallback for non-TimezoneError instances
  return {
    status: 500,
    response: {
      error: {
        message: 'Internal server error',
        code: 'INTERNAL_ERROR'
      }
    }
  };
}

/**
 * Enhanced timezone validation with detailed error messages
 */
function validateTimezone(timezone: string): { isValid: boolean; error?: ErrorResponse } {
  if (!timezone || typeof timezone !== 'string') {
    return {
      isValid: false,
      error: {
        error: {
          message: 'Timezone parameter is required and must be a string',
          code: 'MISSING_TIMEZONE'
        }
      }
    };
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return { isValid: true };
  } catch {
    return {
      isValid: false,
      error: {
        error: {
          message: `Invalid timezone: ${timezone}. Must be a valid IANA timezone identifier (e.g., "America/New_York", "Europe/London", "UTC")`,
          code: 'INVALID_TIMEZONE',
          details: { timezone: [`"${timezone}" is not a valid IANA timezone identifier`] }
        }
      }
    };
  }
}

// GET /api/tasks - Get all tasks with optional query parameters
router.get('/', async (req, res) => {
  try {
    // Parse query parameters with defaults
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 100);
    const sortBy = (req.query.sortBy as string) || 'createdAt';
    const sortOrder = (req.query.sortOrder as string) || 'desc';
    const status = req.query.status as string;
    const timezone = (req.query.timezone as string) || 'UTC'; // Default to UTC if not provided

    // Validate sort parameters
    const validSortFields = ['createdAt', 'startDate', 'endDate', 'progress'];
    const validSortOrders = ['asc', 'desc'];
    
    if (!validSortFields.includes(sortBy) || !validSortOrders.includes(sortOrder)) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Invalid sort parameters',
          code: 'VALIDATION_ERROR'
        }
      };
      return res.status(400).json(errorResponse);
    }

    // Validate timezone with enhanced error handling
    const timezoneValidation = validateTimezone(timezone);
    if (!timezoneValidation.isValid) {
      return res.status(400).json(timezoneValidation.error);
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Build orderBy clause
    const orderByClause: any = {};
    orderByClause[sortBy] = sortOrder;

    // Build where clause for filtering
    const whereClause: any = {};
    
    // Status filtering
    if (status) {
      // Convert API status to Prisma enum
      const statusMapping: Record<string, string> = {
        'Not Started': 'NOT_STARTED',
        'In Progress': 'IN_PROGRESS',
        'Completed': 'COMPLETED',
        'On Hold': 'ON_HOLD'
      };
      whereClause.status = statusMapping[status] || status;
    }

    // Get tasks and total count with filtering
    const [tasks, totalCount] = await Promise.all([
      prisma.task.findMany({
        where: whereClause,
        orderBy: orderByClause,
        skip,
        take: limit
      }),
      prisma.task.count({
        where: whereClause
      })
    ]);

    // Transform tasks to include timezone-converted dates
    const transformedTasks = tasks.map(task => ({
      ...task,
      startDate: timezoneConverter.utcToLocalDate(task.startDate, timezone),
      endDate: task.endDate ? timezoneConverter.utcToLocalDate(task.endDate, timezone) : null,
      // Keep timestamps as ISO strings (no conversion needed for display)
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString()
    }));

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit);
    const hasNextPage = page < totalPages;
    const hasPreviousPage = page > 1;

    return res.json({
      data: transformedTasks,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasNextPage,
        hasPreviousPage
      }
    });

  } catch (error) {
    console.error('Error fetching tasks:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to fetch tasks',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

// GET /api/tasks/search - Search tasks with filters
router.get('/search', async (req, res) => {
  try {
    // Validate query parameters using Zod schema
    const validationResult = SearchTasksSchema.safeParse(req.query);
    
    if (!validationResult.success) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Invalid search parameters',
          code: 'VALIDATION_ERROR',
          details: validationResult.error.flatten().fieldErrors
        }
      };
      return res.status(400).json(errorResponse);
    }

    const {
      query,
      status,
      startDateFrom,
      startDateTo,
      endDateFrom,
      endDateTo,
      timezone = 'UTC', // Default to UTC if not provided
      page,
      limit,
      sortBy,
      sortOrder
    } = validationResult.data;

    // Validate timezone if provided with enhanced error handling
    if (timezone) {
      const timezoneValidation = validateTimezone(timezone);
      if (!timezoneValidation.isValid) {
        return res.status(400).json(timezoneValidation.error);
      }
    }

    // Build the where clause for filtering
    const whereClause: any = {};

    // Text search using case-insensitive contains (simpler approach)
    if (query && query.trim()) {
      whereClause.description = {
        contains: query.trim(),
        mode: 'insensitive'
      };
    }

    // Status filtering
    if (status) {
      // Convert API status to Prisma enum
      const statusMapping: Record<string, string> = {
        'Not Started': 'NOT_STARTED',
        'In Progress': 'IN_PROGRESS',
        'Completed': 'COMPLETED',
        'On Hold': 'ON_HOLD'
      };
      whereClause.status = statusMapping[status] || status;
    }

    // Date range filtering for start date with timezone conversion
    if (startDateFrom || startDateTo) {
      whereClause.startDate = {};
      try {
        if (startDateFrom) {
          // Convert local date to UTC for database query with DST handling
          const startDateFromUTC = timezoneConverter.safeLocalDateToUTCWithDST(startDateFrom, timezone);
          whereClause.startDate.gte = startDateFromUTC;
        }
        if (startDateTo) {
          // Convert local date to end of day UTC for database query with DST handling
          const { endUTC } = timezoneConverter.dateRangeToUTC(startDateTo, startDateTo, timezone);
          whereClause.startDate.lte = endUTC;
        }
      } catch (timezoneError) {
        const { status, response } = handleTimezoneError(timezoneError);
        return res.status(status).json(response);
      }
    }

    // Date range filtering for end date with timezone conversion
    if (endDateFrom || endDateTo) {
      whereClause.endDate = {};
      try {
        if (endDateFrom) {
          // Convert local date to UTC for database query with DST handling
          const endDateFromUTC = timezoneConverter.safeLocalDateToUTCWithDST(endDateFrom, timezone);
          whereClause.endDate.gte = endDateFromUTC;
        }
        if (endDateTo) {
          // Convert local date to end of day UTC for database query with DST handling
          const { endUTC } = timezoneConverter.dateRangeToUTC(endDateTo, endDateTo, timezone);
          whereClause.endDate.lte = endUTC;
        }
      } catch (timezoneError) {
        const { status, response } = handleTimezoneError(timezoneError);
        return res.status(status).json(response);
      }
    }

    // Build the orderBy clause
    const orderByClause: any = {};
    if (sortBy === 'createdAt') {
      orderByClause.createdAt = sortOrder;
    } else if (sortBy === 'startDate') {
      orderByClause.startDate = sortOrder;
    } else if (sortBy === 'endDate') {
      orderByClause.endDate = sortOrder;
    } else if (sortBy === 'progress') {
      orderByClause.progress = sortOrder;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute the search query
    const [tasks, totalCount] = await Promise.all([
      prisma.task.findMany({
        where: whereClause,
        orderBy: orderByClause,
        skip,
        take: limit
      }),
      prisma.task.count({
        where: whereClause
      })
    ]);

    // Transform tasks to include timezone-converted dates
    const transformedTasks = tasks.map(task => ({
      ...task,
      startDate: timezoneConverter.utcToLocalDate(task.startDate, timezone),
      endDate: task.endDate ? timezoneConverter.utcToLocalDate(task.endDate, timezone) : null,
      // Keep timestamps as ISO strings (no conversion needed for display)
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString()
    }));

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit);
    const hasNextPage = page < totalPages;
    const hasPreviousPage = page > 1;

    // Return search results with pagination metadata
    return res.json({
      data: transformedTasks,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasNextPage,
        hasPreviousPage
      }
    });

  } catch (error) {
    console.error('Error searching tasks:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to search tasks',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

// GET /api/tasks/:id - Get a specific task
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const timezone = (req.query.timezone as string) || 'UTC'; // Default to UTC if not provided

    // Validate timezone with enhanced error handling
    const timezoneValidation = validateTimezone(timezone);
    if (!timezoneValidation.isValid) {
      return res.status(400).json(timezoneValidation.error);
    }

    const task = await prisma.task.findUnique({
      where: { id }
    });

    if (!task) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Task not found',
          code: 'NOT_FOUND'
        }
      };
      return res.status(404).json(errorResponse);
    }

    // Transform task to include timezone-converted dates
    const transformedTask = {
      ...task,
      startDate: timezoneConverter.utcToLocalDate(task.startDate, timezone),
      endDate: task.endDate ? timezoneConverter.utcToLocalDate(task.endDate, timezone) : null,
      // Keep timestamps as ISO strings (no conversion needed for display)
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString()
    };

    return res.json(transformedTask);

  } catch (error) {
    console.error('Error fetching task:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to fetch task',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

// POST /api/tasks - Create a new task
router.post('/', async (req, res) => {
  try {
    // Validate request body using Zod schema
    const validationResult = CreateTaskSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details: validationResult.error.flatten().fieldErrors
        }
      };
      return res.status(400).json(errorResponse);
    }

    const { description, startDate, endDate, timezone } = validationResult.data;

    try {
      // Validate date range with comprehensive edge case checking
      const dateRangeValidation = timezoneConverter.validateDateRangeWithEdgeCases(
        startDate, 
        endDate || startDate, 
        timezone
      );

      if (!dateRangeValidation.isValid) {
        const errorResponse: ErrorResponse = {
          error: {
            message: 'Date validation failed',
            code: 'INVALID_DATE_RANGE',
            details: {
              dateRange: dateRangeValidation.errors
            }
          }
        };
        return res.status(400).json(errorResponse);
      }

      // Log any warnings
      if (dateRangeValidation.warnings.length > 0) {
        console.warn('Date validation warnings:', dateRangeValidation.warnings);
      }

      // Use corrected dates if available
      const finalStartDate = dateRangeValidation.correctedStartDate || startDate;
      const finalEndDate = endDate ? (dateRangeValidation.correctedEndDate || endDate) : null;

      // Convert local dates to UTC timestamps using enhanced DST handling
      const startDateUTC = timezoneConverter.safeLocalDateToUTCWithDST(finalStartDate, timezone);
      const endDateUTC = finalEndDate ? timezoneConverter.safeLocalDateToUTCWithDST(finalEndDate, timezone) : null;

      // Additional business logic validation
      // Validate that end date is after start date if provided
      if (endDateUTC && endDateUTC <= startDateUTC) {
        const errorResponse: ErrorResponse = {
          error: {
            message: 'End date must be after start date',
            code: 'INVALID_DATE_RANGE',
            details: {
              endDate: ['End date must be after start date']
            }
          }
        };
        return res.status(400).json(errorResponse);
      }

      // Create task with timezone-converted UTC timestamps
      const newTask = await prisma.task.create({
        data: {
          description,
          startDate: startDateUTC,
          endDate: endDateUTC,
          progress: 0, // Default progress
          status: 'NOT_STARTED' // Default status
        }
      });

      // Return the created task
      return res.status(201).json(newTask);

    } catch (timezoneError) {
      // Handle timezone conversion errors with enhanced error handling
      const { status, response } = handleTimezoneError(timezoneError);
      return res.status(status).json(response);
    }

  } catch (error) {
    console.error('Error creating task:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to create task',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

// PUT /api/tasks/:id - Update an existing task
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Validate that the task exists
    const existingTask = await prisma.task.findUnique({
      where: { id }
    });

    if (!existingTask) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Task not found',
          code: 'NOT_FOUND'
        }
      };
      return res.status(404).json(errorResponse);
    }

    // Validate request body using Zod schema
    const validationResult = UpdateTaskSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details: validationResult.error.flatten().fieldErrors
        }
      };
      return res.status(400).json(errorResponse);
    }

    const updateData = validationResult.data;

    try {
      // Business logic validation for dates with timezone conversion
      if (updateData.startDate || updateData.endDate) {
        const timezone = updateData.timezone!; // We know it exists due to schema validation
        
        // Use existing dates if not being updated
        const finalStartDate = updateData.startDate || timezoneConverter.utcToLocalDate(existingTask.startDate, timezone);
        const finalEndDate = updateData.endDate || (existingTask.endDate ? timezoneConverter.utcToLocalDate(existingTask.endDate, timezone) : null);

        // Validate date range with comprehensive edge case checking
        if (finalEndDate) {
          const dateRangeValidation = timezoneConverter.validateDateRangeWithEdgeCases(
            finalStartDate,
            finalEndDate,
            timezone
          );

          if (!dateRangeValidation.isValid) {
            const errorResponse: ErrorResponse = {
              error: {
                message: 'Date validation failed',
                code: 'INVALID_DATE_RANGE',
                details: {
                  dateRange: dateRangeValidation.errors
                }
              }
            };
            return res.status(400).json(errorResponse);
          }

          // Log any warnings
          if (dateRangeValidation.warnings.length > 0) {
            console.warn('Date validation warnings:', dateRangeValidation.warnings);
          }
        }
      }

      // Prepare update data with automatic status management
      const finalUpdateData: any = {};

      // Copy basic fields
      if (updateData.description !== undefined) {
        finalUpdateData.description = updateData.description;
      }
      
      // Handle date fields with timezone conversion
      if (updateData.startDate !== undefined && updateData.timezone) {
        finalUpdateData.startDate = timezoneConverter.safeLocalDateToUTCWithDST(updateData.startDate, updateData.timezone);
      }
      if (updateData.endDate !== undefined && updateData.timezone) {
        finalUpdateData.endDate = timezoneConverter.safeLocalDateToUTCWithDST(updateData.endDate, updateData.timezone);
      }

      // Handle progress and automatic status updates
      let finalProgress = updateData.progress !== undefined ? updateData.progress : existingTask.progress;
      let finalStatus = updateData.status !== undefined ? updateData.status : existingTask.status;

      // Convert API status values to Prisma enum values
      const statusMapping: Record<string, string> = {
        'Not Started': 'NOT_STARTED',
        'In Progress': 'IN_PROGRESS',
        'Completed': 'COMPLETED',
        'On Hold': 'ON_HOLD'
      };

      // Apply automatic status management rules based on progress
      if (updateData.progress !== undefined) {
        if (updateData.progress === 100) {
          // When progress is set to 100%, automatically set status to "Completed"
          finalStatus = 'Completed';
        } else if (updateData.progress > 0 && updateData.progress < 100 && existingTask.status === 'NOT_STARTED') {
          // When progress is between 1-99% and current status is "Not Started", set to "In Progress"
          finalStatus = 'In Progress';
        }
      }

      // Manual status changes override automatic updates (if both progress and status are provided)
      if (updateData.status !== undefined && updateData.progress !== undefined) {
        // User explicitly set both - use the provided status
        finalStatus = updateData.status;
      } else if (updateData.status !== undefined) {
        // User only set status - use it
        finalStatus = updateData.status;
      }

      finalUpdateData.progress = finalProgress;
      finalUpdateData.status = statusMapping[finalStatus] || finalStatus;

      // Update the task
      const updatedTask = await prisma.task.update({
        where: { id },
        data: finalUpdateData
      });

      return res.json(updatedTask);

    } catch (timezoneError) {
      // Handle timezone conversion errors with enhanced error handling
      const { status, response } = handleTimezoneError(timezoneError);
      return res.status(status).json(response);
    }

  } catch (error) {
    console.error('Error updating task:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to update task',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

// DELETE /api/tasks/:id - Delete a task
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Validate that the task exists before attempting deletion
    const existingTask = await prisma.task.findUnique({
      where: { id }
    });

    if (!existingTask) {
      const errorResponse: ErrorResponse = {
        error: {
          message: 'Task not found',
          code: 'NOT_FOUND'
        }
      };
      return res.status(404).json(errorResponse);
    }

    // Permanently remove the task from the system
    await prisma.task.delete({
      where: { id }
    });

    // Return success response with no content
    return res.status(204).send();

  } catch (error) {
    console.error('Error deleting task:', error);
    
    const errorResponse: ErrorResponse = {
      error: {
        message: 'Failed to delete task',
        code: 'INTERNAL_ERROR'
      }
    };
    
    return res.status(500).json(errorResponse);
  }
});

export default router;