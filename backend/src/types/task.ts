import { z } from 'zod'

export const TaskStatusEnum = z.enum(['Not Started', 'In Progress', 'Completed', 'On Hold'])
export type TaskStatus = z.infer<typeof TaskStatusEnum>

export const CreateTaskSchema = z.object({
  description: z.string().min(1, 'Description is required').max(500, 'Description must be less than 500 characters'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
  endDate: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format').optional()
  ),
  timezone: z.string().min(1, 'Timezone is required'),
})

export const UpdateTaskSchema = z.object({
  description: z.string().min(1).max(500).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format').optional(),
  endDate: z.preprocess(
    (val) => val === '' || val === null ? undefined : val,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format').optional()
  ),
  progress: z.number().int().min(0).max(100).optional(),
  status: TaskStatusEnum.optional(),
  timezone: z.string().optional(),
}).refine(
  (data) => {
    // Ensure at least one field is provided for update
    return Object.values(data).some(value => value !== undefined);
  },
  {
    message: "At least one field must be provided for update"
  }
).refine(
  (data) => {
    // If date fields are provided, timezone must also be provided
    if ((data.startDate || data.endDate) && !data.timezone) {
      return false;
    }
    return true;
  },
  {
    message: "Timezone is required when updating date fields"
  }
)

export const SearchTasksSchema = z.object({
  query: z.string().optional(),
  status: TaskStatusEnum.optional(),
  startDateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date from must be in YYYY-MM-DD format').optional(),
  startDateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date to must be in YYYY-MM-DD format').optional(),
  endDateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date from must be in YYYY-MM-DD format').optional(),
  endDateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date to must be in YYYY-MM-DD format').optional(),
  timezone: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  sortBy: z.enum(['createdAt', 'startDate', 'endDate', 'progress']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

export type CreateTaskRequest = z.infer<typeof CreateTaskSchema>
export type UpdateTaskRequest = z.infer<typeof UpdateTaskSchema>
export type SearchTasksRequest = z.infer<typeof SearchTasksSchema>

export interface ErrorResponse {
  error: {
    message: string
    code: string
    details?: Record<string, string[]>
  }
}