import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { timezoneService } from '../services/TimezoneService'
import type { Task, CreateTaskRequest, UpdateTaskRequest, SearchTasksRequest } from '../types/task'

// Query keys for React Query cache management
export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (params?: SearchTasksRequest, timezone?: string) => [...taskKeys.lists(), params, timezone] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string, timezone?: string) => [...taskKeys.details(), id, timezone] as const,
  search: (params: SearchTasksRequest, timezone?: string) => [...taskKeys.all, 'search', params, timezone] as const,
}

// API response types for paginated data
interface PaginatedResponse<T> {
  data: T[]
  pagination: {
    page: number
    limit: number
    totalCount: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
}

// Fetch all tasks
export const useTasks = (params?: SearchTasksRequest) => {
  const userTimezone = timezoneService.getUserTimezone()
  
  return useQuery({
    queryKey: taskKeys.list(params, userTimezone),
    queryFn: async () => {
      // Add timezone to params if not already present
      const requestParams = {
        ...params,
        timezone: params?.timezone || userTimezone
      }
      
      const response = await api.get<PaginatedResponse<Task>>('/tasks', { params: requestParams })
      return response.data
    },
  })
}

// Fetch single task
export const useTask = (id: string) => {
  const userTimezone = timezoneService.getUserTimezone()
  
  return useQuery({
    queryKey: taskKeys.detail(id, userTimezone),
    queryFn: async () => {
      const response = await api.get<Task>(`/tasks/${id}`, {
        params: { timezone: userTimezone }
      })
      return response.data
    },
    enabled: !!id,
  })
}

// Search tasks
export const useSearchTasks = (params: SearchTasksRequest) => {
  const userTimezone = timezoneService.getUserTimezone()
  
  return useQuery({
    queryKey: taskKeys.search(params, userTimezone),
    queryFn: async () => {
      // Add timezone to params if not already present
      const requestParams = {
        ...params,
        timezone: params.timezone || userTimezone
      }
      
      const response = await api.get<PaginatedResponse<Task>>('/tasks/search', { params: requestParams })
      return response.data
    },
    enabled: !!(params.query || params.status || params.startDateFrom || params.endDateFrom),
  })
}

// Create task mutation
export const useCreateTask = () => {
  const queryClient = useQueryClient()
  const userTimezone = timezoneService.getUserTimezone()
  
  return useMutation({
    mutationFn: async (data: CreateTaskRequest) => {
      // Ensure timezone is included in the request
      const requestData = {
        ...data,
        timezone: data.timezone || userTimezone
      }
      
      const response = await api.post<Task>('/tasks', requestData)
      return response.data
    },
    onSuccess: () => {
      // Invalidate all task list queries with timezone context
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'list'],
        exact: false 
      })
      // Also invalidate search queries
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'search'],
        exact: false 
      })
    },
  })
}

// Update task mutation
export const useUpdateTask = () => {
  const queryClient = useQueryClient()
  const userTimezone = timezoneService.getUserTimezone()
  
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateTaskRequest }) => {
      // Ensure timezone is included if date fields are being updated
      const hasDateFields = data.startDate || data.endDate
      const requestData = hasDateFields ? {
        ...data,
        timezone: data.timezone || userTimezone
      } : data
      
      const response = await api.put<Task>(`/tasks/${id}`, requestData)
      return response.data
    },
    onSuccess: (updatedTask) => {
      // Update the specific task in cache for all timezone variants
      queryClient.setQueriesData(
        { queryKey: ['tasks', 'detail', updatedTask.id], exact: false },
        updatedTask
      )
      
      // Invalidate all task list queries with timezone context
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'list'],
        exact: false 
      })
      // Also invalidate search queries
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'search'],
        exact: false 
      })
    },
  })
}

// Delete task mutation
export const useDeleteTask = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/tasks/${id}`)
      return id
    },
    onSuccess: (deletedId) => {
      // Remove from cache for all timezone variants
      queryClient.removeQueries({ 
        queryKey: ['tasks', 'detail', deletedId],
        exact: false 
      })
      
      // Invalidate all task list queries with timezone context
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'list'],
        exact: false 
      })
      // Also invalidate search queries
      queryClient.invalidateQueries({ 
        queryKey: ['tasks', 'search'],
        exact: false 
      })
    },
  })
}