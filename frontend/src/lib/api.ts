import axios, { AxiosError, AxiosRequestConfig } from 'axios'
import { timezoneService, TimezoneError } from '../services/TimezoneService'

/**
 * Interface for retry configuration
 */
interface RetryConfig {
  maxRetries: number;
  retryDelay: number;
  retryCondition?: (error: AxiosError) => boolean;
}

/**
 * Default retry configuration for timezone-related errors
 */
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  retryDelay: 1000,
  retryCondition: (error: AxiosError) => {
    // Retry on timezone-related errors or network issues
    const isTimezoneError = error.response?.data?.error?.code?.includes('TIMEZONE')
    const isNetworkError = !error.response && error.code !== 'ECONNABORTED'
    const isServerError = error.response?.status && error.response.status >= 500
    
    return isTimezoneError || isNetworkError || isServerError
  }
}

// Create axios instance with base configuration
export const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || 'http://localhost:3001/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor for adding auth tokens and timezone information
api.interceptors.request.use(
  (config) => {
    // Add auth token here when authentication is implemented
    
    // Add timezone information for requests with date fields
    const hasDateFields = config.data && (
      config.data.startDate || 
      config.data.endDate || 
      config.data.startDateFrom || 
      config.data.startDateTo || 
      config.data.endDateFrom || 
      config.data.endDateTo
    )
    
    // Add timezone as query parameter for GET requests with date filters
    const hasDateParams = config.params && (
      config.params.startDateFrom || 
      config.params.startDateTo || 
      config.params.endDateFrom || 
      config.params.endDateTo
    )
    
    // Add timezone header for all requests that might need it
    if (hasDateFields || hasDateParams || config.method === 'get') {
      try {
        const userTimezone = timezoneService.getUserTimezone()
        config.headers['X-User-Timezone'] = userTimezone
        
        // Also add as query parameter for GET requests
        if (config.method === 'get' && (hasDateParams || config.url?.includes('/tasks'))) {
          config.params = {
            ...config.params,
            timezone: userTimezone
          }
        }
      } catch (error) {
        console.warn('Failed to get user timezone for request:', error)
        // Fallback to UTC
        config.headers['X-User-Timezone'] = 'UTC'
        if (config.method === 'get' && (hasDateParams || config.url?.includes('/tasks'))) {
          config.params = {
            ...config.params,
            timezone: 'UTC'
          }
        }
      }
    }
    
    // Ensure timezone is included in request body for POST/PUT requests with date fields
    if (hasDateFields && !config.data.timezone) {
      try {
        config.data.timezone = timezoneService.getUserTimezone()
      } catch (error) {
        console.warn('Failed to get user timezone for request body:', error)
        config.data.timezone = 'UTC'
      }
    }
    
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor for handling common errors and date transformation
api.interceptors.response.use(
  (response) => {
    // Transform date fields in response data if needed
    if (response.data) {
      response.data = transformResponseDates(response.data)
    }
    return response
  },
  async (error: AxiosError) => {
    // Handle timezone-specific errors
    if (error.response?.data?.error?.code?.includes('TIMEZONE')) {
      const errorCode = error.response.data.error.code
      const errorMessage = error.response.data.error.message
      
      // Show user notification for timezone errors
      timezoneService.showTimezoneNotification(
        timezoneService.getTimezoneErrorMessage(new TimezoneError(errorMessage, errorCode)),
        'error'
      )
      
      // For certain timezone errors, try to refresh timezone detection
      if (errorCode === 'INVALID_TIMEZONE' || errorCode === 'TIMEZONE_CONVERSION_ERROR') {
        try {
          console.log('Attempting to refresh timezone detection due to API error')
          await timezoneService.retryTimezoneDetection(2)
          
          // Show success notification
          timezoneService.showTimezoneNotification(
            'Timezone detection refreshed. Please try your request again.',
            'info'
          )
        } catch (retryError) {
          console.error('Failed to refresh timezone detection:', retryError)
          timezoneService.showTimezoneNotification(
            'Unable to refresh timezone detection. Using UTC as fallback.',
            'warning'
          )
        }
      }
    }
    
    // Handle common error scenarios
    if (error.response?.status === 401) {
      // Handle unauthorized access (future enhancement)
      console.warn('Unauthorized access')
    } else if (error.response?.status === 404) {
      // Handle not found errors
      const message = error.response?.data?.error?.message || 'Resource not found'
      error.message = message
    } else if (error.response?.status === 400) {
      // Handle validation errors
      const errorData = error.response?.data?.error
      if (errorData?.details) {
        // Format validation errors for display
        const fieldErrors = Object.entries(errorData.details)
          .map(([field, errors]) => `${field}: ${(errors as string[]).join(', ')}`)
          .join('; ')
        error.message = `Validation failed: ${fieldErrors}`
      } else {
        error.message = errorData?.message || 'Invalid request'
      }
    } else if (error.response?.status >= 500) {
      // Handle server errors
      const message = error.response?.data?.error?.message || 'Internal server error'
      error.message = `Server error: ${message}`
    } else if (error.code === 'ECONNABORTED') {
      // Handle timeout errors
      error.message = 'Request timed out. Please try again.'
    } else if (error.code === 'ERR_NETWORK') {
      // Handle network errors
      error.message = 'Network error. Please check your connection and try again.'
    }
    
    return Promise.reject(error)
  }
)

/**
 * Transform date fields in API responses
 * Ensures dates are in the correct format for frontend consumption
 */
function transformResponseDates(data: any): any {
  if (!data || typeof data !== 'object') {
    return data
  }
  
  // Handle arrays
  if (Array.isArray(data)) {
    return data.map(transformResponseDates)
  }
  
  // Handle paginated responses
  if (data.data && Array.isArray(data.data)) {
    return {
      ...data,
      data: data.data.map(transformResponseDates)
    }
  }
  
  // Handle objects with date fields
  const transformed = { ...data }
  
  // Transform common date fields
  const dateFields = ['startDate', 'endDate', 'createdAt', 'updatedAt']
  
  for (const field of dateFields) {
    if (transformed[field] && typeof transformed[field] === 'string') {
      // For startDate and endDate, ensure they're in YYYY-MM-DD format
      if (field === 'startDate' || field === 'endDate') {
        // If it's already in YYYY-MM-DD format, keep it
        if (/^\d{4}-\d{2}-\d{2}$/.test(transformed[field])) {
          continue
        }
        // If it's an ISO string, convert to YYYY-MM-DD using TimezoneService
        try {
          transformed[field] = timezoneService.formatDateForPicker(transformed[field])
        } catch (error) {
          console.warn(`Failed to transform date field ${field}:`, error)
        }
      }
      // For timestamps (createdAt, updatedAt), keep as ISO strings
      // They're already in the correct format from the backend
    }
  }
  
  return transformed
}

/**
 * Retry API requests with exponential backoff
 * Specifically designed for handling timezone-related errors
 * 
 * @param requestFn - Function that returns a Promise for the API request
 * @param config - Retry configuration
 * @returns Promise that resolves to the API response
 */
export async function retryApiRequest<T>(
  requestFn: () => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const finalConfig = { ...DEFAULT_RETRY_CONFIG, ...config }
  let lastError: AxiosError | Error
  
  for (let attempt = 0; attempt <= finalConfig.maxRetries; attempt++) {
    try {
      return await requestFn()
    } catch (error) {
      lastError = error as AxiosError | Error
      
      // Don't retry on the last attempt
      if (attempt === finalConfig.maxRetries) {
        break
      }
      
      // Check if we should retry this error
      if (error instanceof Error && 'response' in error) {
        const axiosError = error as AxiosError
        if (finalConfig.retryCondition && !finalConfig.retryCondition(axiosError)) {
          // Don't retry this type of error
          break
        }
      }
      
      // Wait before retrying
      const delay = finalConfig.retryDelay * Math.pow(2, attempt)
      console.warn(`API request failed (attempt ${attempt + 1}/${finalConfig.maxRetries + 1}), retrying in ${delay}ms:`, error)
      
      await new Promise(resolve => setTimeout(resolve, delay))
      
      // For timezone errors, try to refresh timezone detection
      if (error instanceof Error && 'response' in error) {
        const axiosError = error as AxiosError
        if (axiosError.response?.data?.error?.code?.includes('TIMEZONE')) {
          try {
            console.log('Refreshing timezone detection before retry')
            await timezoneService.retryTimezoneDetection(1)
          } catch (timezoneError) {
            console.warn('Failed to refresh timezone detection:', timezoneError)
          }
        }
      }
    }
  }
  
  // All retries failed
  throw lastError!
}

/**
 * Enhanced API client with built-in retry logic for timezone errors
 */
export const apiWithRetry = {
  get: <T>(url: string, config?: AxiosRequestConfig) => 
    retryApiRequest(() => api.get<T>(url, config)),
  
  post: <T>(url: string, data?: any, config?: AxiosRequestConfig) => 
    retryApiRequest(() => api.post<T>(url, data, config)),
  
  put: <T>(url: string, data?: any, config?: AxiosRequestConfig) => 
    retryApiRequest(() => api.put<T>(url, data, config)),
  
  delete: <T>(url: string, config?: AxiosRequestConfig) => 
    retryApiRequest(() => api.delete<T>(url, config)),
}

export default api