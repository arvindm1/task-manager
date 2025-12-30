export interface Task {
  id: string
  description: string
  startDate: string // YYYY-MM-DD format for display
  endDate?: string  // YYYY-MM-DD format for display
  progress: number // 0-100
  status: TaskStatus
  createdAt: string // ISO string for timestamps
  updatedAt: string // ISO string for timestamps
}

export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'On Hold'

export interface CreateTaskRequest {
  description: string
  startDate: string // YYYY-MM-DD format
  endDate?: string  // YYYY-MM-DD format
  timezone: string  // User's IANA timezone
}

export interface UpdateTaskRequest {
  description?: string
  startDate?: string // YYYY-MM-DD format
  endDate?: string   // YYYY-MM-DD format
  progress?: number
  status?: TaskStatus
  timezone?: string  // User's IANA timezone for date fields
}

export interface SearchTasksRequest {
  query?: string
  status?: TaskStatus
  startDateFrom?: string // YYYY-MM-DD format
  startDateTo?: string   // YYYY-MM-DD format
  endDateFrom?: string   // YYYY-MM-DD format
  endDateTo?: string     // YYYY-MM-DD format
  timezone?: string      // User's IANA timezone
  page?: number
  limit?: number
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export interface ErrorResponse {
  error: {
    message: string
    code: string
    details?: Record<string, string[]>
  }
}