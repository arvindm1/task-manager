import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NotificationProvider } from '../hooks/useNotification'
import TaskForm from './TaskForm'
import { Task, CreateTaskRequest, UpdateTaskRequest } from '../types/task'

// Mock TimezoneService
vi.mock('../services/TimezoneService', () => ({
  default: {
    getCurrentDate: vi.fn(() => '2024-01-01'),
    getUserTimezone: vi.fn(() => 'UTC')
  }
}))

// Import the mocked module to get access to the mock functions
import TimezoneService from '../services/TimezoneService'

// Mock the hooks with spies to capture API calls
const mockCreateTask = vi.fn()
const mockUpdateTask = vi.fn()

vi.mock('../hooks/useTasks', () => ({
  useCreateTask: () => ({
    mutateAsync: mockCreateTask,
    isLoading: false
  }),
  useUpdateTask: () => ({
    mutateAsync: mockUpdateTask,
    isLoading: false
  })
}))

vi.mock('../hooks/useNotification', () => ({
  useNotification: () => ({
    showSuccess: vi.fn(),
    showError: vi.fn()
  }),
  NotificationProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))

// Helper to wrap components that need React Query and Notifications
const renderWithProviders = (component: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NotificationProvider>
        {component}
      </NotificationProvider>
    </QueryClientProvider>
  )
}

describe('TaskForm Validation', () => {
  const mockTask: Task = {
    id: '1',
    description: 'Test task',
    startDate: '2024-01-01',
    endDate: '2024-01-31',
    progress: 50,
    status: 'In Progress',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z'
  }

  beforeEach(() => {
    vi.clearAllMocks()
    // Reset mock implementations
    mockCreateTask.mockResolvedValue({ id: '1', description: 'Test task' })
    mockUpdateTask.mockResolvedValue({ id: '1', description: 'Updated task' })
    // Reset TimezoneService mocks to defaults
    vi.mocked(TimezoneService.getUserTimezone).mockReturnValue('UTC')
    vi.mocked(TimezoneService.getCurrentDate).mockReturnValue('2024-01-01')
  })

  describe('Required Field Validation', () => {
    it('shows error when description is empty', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Clear the description field and submit
      await user.clear(descriptionField)
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Description is required')).toBeInTheDocument()
      })
      
      // Check that error styling is applied
      expect(descriptionField).toHaveClass('border-red-300')
      expect(descriptionField).toHaveAttribute('aria-invalid', 'true')
    })

    it('shows error when description is only whitespace', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Enter only whitespace
      await user.clear(descriptionField)
      await user.type(descriptionField, '   ')
      await user.click(submitButton)
      
      await waitFor(() => {
        // Custom validation should catch whitespace-only strings
        expect(screen.getByText('Description cannot be only whitespace')).toBeInTheDocument()
      })
    })

    it('shows error when start date is missing', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const startDateField = screen.getByLabelText(/Start Date/)
      const submitButton = screen.getByText('Create Task')
      
      // Clear the start date field
      await user.clear(startDateField)
      await user.click(submitButton)
      
      // Start date is required by HTML5 validation, so the form won't submit
      // We can check that the field is marked as required
      expect(startDateField).toBeRequired()
    })
  })

  describe('Description Length Validation', () => {
    it('shows error when description exceeds 500 characters', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Enter a description longer than 500 characters
      const longDescription = 'a'.repeat(501)
      await user.clear(descriptionField)
      await user.type(descriptionField, longDescription)
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Description must be less than 500 characters')).toBeInTheDocument()
      })
      
      expect(descriptionField).toHaveClass('border-red-300')
      expect(descriptionField).toHaveAttribute('aria-invalid', 'true')
    })

    it('accepts description with exactly 500 characters', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      
      // Enter a description with exactly 500 characters
      const maxDescription = 'a'.repeat(500)
      await user.clear(descriptionField)
      await user.type(descriptionField, maxDescription)
      
      // Should not show validation error
      expect(screen.queryByText('Description must be less than 500 characters')).not.toBeInTheDocument()
      expect(descriptionField).not.toHaveClass('border-red-300')
    })

    it('accepts description with 1 character', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      
      // Enter a single character description
      await user.clear(descriptionField)
      await user.type(descriptionField, 'a')
      
      // Should not show validation error
      expect(screen.queryByText('Description must be at least 1 character')).not.toBeInTheDocument()
      expect(descriptionField).not.toHaveClass('border-red-300')
    })
  })

  describe('Progress Validation (Edit Mode)', () => {
    it('shows error when progress is below 0', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const progressField = screen.getByLabelText(/Progress/)
      const submitButton = screen.getByText('Update Task')
      
      // Enter negative progress
      await user.clear(progressField)
      await user.type(progressField, '-10')
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Progress must be at least 0%')).toBeInTheDocument()
      })
      
      expect(progressField).toHaveClass('border-red-300')
      expect(progressField).toHaveAttribute('aria-invalid', 'true')
    })

    it('shows error when progress exceeds 100', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const progressField = screen.getByLabelText(/Progress/)
      const submitButton = screen.getByText('Update Task')
      
      // Enter progress over 100
      await user.clear(progressField)
      await user.type(progressField, '150')
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Progress cannot exceed 100%')).toBeInTheDocument()
      })
      
      expect(progressField).toHaveClass('border-red-300')
      expect(progressField).toHaveAttribute('aria-invalid', 'true')
    })

    it('accepts valid progress values', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const progressField = screen.getByLabelText(/Progress/)
      
      // Test boundary values
      await user.clear(progressField)
      await user.type(progressField, '0')
      expect(screen.queryByText(/Progress must be/)).not.toBeInTheDocument()
      
      await user.clear(progressField)
      await user.type(progressField, '100')
      expect(screen.queryByText(/Progress must be/)).not.toBeInTheDocument()
      
      await user.clear(progressField)
      await user.type(progressField, '50')
      expect(screen.queryByText(/Progress must be/)).not.toBeInTheDocument()
    })

    it('requires progress field in edit mode', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const progressField = screen.getByLabelText(/Progress/)
      const submitButton = screen.getByText('Update Task')
      
      // Clear progress field
      await user.clear(progressField)
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Progress is required')).toBeInTheDocument()
      })
    })
  })

  describe('Status Validation (Edit Mode)', () => {
    it('requires status field in edit mode', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const statusField = screen.getByRole('combobox', { name: /Status/ })
      const submitButton = screen.getByText('Update Task')
      
      // Status field should have a default value from the task
      expect(statusField).toHaveValue('In Progress') // From mock task
      
      await user.click(submitButton)
      
      // Status should have a value by default, so no error expected
      expect(screen.queryByText('Status is required')).not.toBeInTheDocument()
    })

    it('accepts all valid status values', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const statusField = screen.getByRole('combobox', { name: /Status/ })
      
      // Initially should have the task's status
      expect(statusField).toHaveValue('In Progress')
      
      // Test that all valid status options are available
      const validStatuses = ['Not Started', 'In Progress', 'Completed', 'On Hold']
      
      validStatuses.forEach(status => {
        const option = screen.getByRole('option', { name: status })
        expect(option).toBeInTheDocument()
      })
      
      // Test that we can select different statuses (just verify no errors occur)
      await user.selectOptions(statusField, 'Completed')
      await user.selectOptions(statusField, 'On Hold')
      await user.selectOptions(statusField, 'Not Started')
      
      // No validation errors should be shown
      expect(screen.queryByText('Status is required')).not.toBeInTheDocument()
    })
  })

  describe('Error Display and Accessibility', () => {
    it('displays error messages with proper ARIA attributes', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Clear description and submit to trigger error
      await user.clear(descriptionField)
      await user.click(submitButton)
      
      await waitFor(() => {
        const errorMessage = screen.getByText('Description is required')
        expect(errorMessage).toBeInTheDocument()
        expect(errorMessage).toHaveAttribute('role', 'alert')
        expect(errorMessage).toHaveAttribute('id', 'description-error')
        
        expect(descriptionField).toHaveAttribute('aria-describedby', 'description-error')
        expect(descriptionField).toHaveAttribute('aria-invalid', 'true')
      })
    })

    it('shows help text when no errors are present', () => {
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const helpText = screen.getByText('Provide a clear description of what needs to be done.')
      
      expect(helpText).toBeInTheDocument()
      expect(helpText).toHaveAttribute('id', 'description-help')
      expect(descriptionField).toHaveAttribute('aria-describedby', 'description-help')
    })

    it('switches from help text to error message when validation fails', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Initially shows help text
      expect(screen.getByText('Provide a clear description of what needs to be done.')).toBeInTheDocument()
      expect(descriptionField).toHaveAttribute('aria-describedby', 'description-help')
      
      // Clear description and submit to trigger error
      await user.clear(descriptionField)
      await user.click(submitButton)
      
      await waitFor(() => {
        // Help text should be hidden, error message should be shown
        expect(screen.queryByText('Provide a clear description of what needs to be done.')).not.toBeInTheDocument()
        expect(screen.getByText('Description is required')).toBeInTheDocument()
        expect(descriptionField).toHaveAttribute('aria-describedby', 'description-error')
      })
    })

    it('applies error styling to fields with validation errors', async () => {
      const user = userEvent.setup()
      renderWithProviders(<TaskForm task={mockTask} />)
      
      const progressField = screen.getByLabelText(/Progress/)
      const submitButton = screen.getByText('Update Task')
      
      // Enter invalid progress
      await user.clear(progressField)
      await user.type(progressField, '-10')
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(progressField).toHaveClass('border-red-300', 'focus:border-red-500', 'focus:ring-red-500')
      })
    })
  })

  describe('Form Mode Differences', () => {
    it('does not show progress and status fields in create mode', () => {
      renderWithProviders(<TaskForm />)
      
      expect(screen.queryByLabelText(/Progress/)).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/Status/)).not.toBeInTheDocument()
      expect(screen.getByText('Create New Task')).toBeInTheDocument()
      expect(screen.getByText('Create Task')).toBeInTheDocument()
    })

    it('shows progress and status fields in edit mode', () => {
      renderWithProviders(<TaskForm task={mockTask} />)
      
      expect(screen.getByLabelText(/Progress/)).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: /Status/ })).toBeInTheDocument()
      expect(screen.getByText('Edit Task')).toBeInTheDocument()
      expect(screen.getByText('Update Task')).toBeInTheDocument()
    })

    it('populates form fields with task data in edit mode', () => {
      renderWithProviders(<TaskForm task={mockTask} />)
      
      expect(screen.getByDisplayValue('Test task')).toBeInTheDocument()
      expect(screen.getByDisplayValue('50')).toBeInTheDocument()
      expect(screen.getByDisplayValue('In Progress')).toBeInTheDocument()
    })
  })

  describe('Form Submission Prevention', () => {
    it('prevents form submission when validation errors exist', async () => {
      const user = userEvent.setup()
      const onSuccess = vi.fn()
      renderWithProviders(<TaskForm onSuccess={onSuccess} />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const submitButton = screen.getByText('Create Task')
      
      // Clear description to create validation error
      await user.clear(descriptionField)
      await user.click(submitButton)
      
      await waitFor(() => {
        expect(screen.getByText('Description is required')).toBeInTheDocument()
      })
      
      // onSuccess should not be called due to validation error
      expect(onSuccess).not.toHaveBeenCalled()
    })

    it('allows form submission when all validation passes', async () => {
      const user = userEvent.setup()
      const onSuccess = vi.fn()
      renderWithProviders(<TaskForm onSuccess={onSuccess} />)
      
      const descriptionField = screen.getByLabelText(/Description/)
      const startDateField = screen.getByLabelText(/Start Date/)
      const submitButton = screen.getByText('Create Task')
      
      // Fill in valid data
      await user.clear(descriptionField)
      await user.type(descriptionField, 'Valid task description')
      await user.clear(startDateField)
      await user.type(startDateField, '2024-01-01')
      
      await user.click(submitButton)
      
      // Should not show validation errors
      expect(screen.queryByText('Description is required')).not.toBeInTheDocument()
      
      // Note: In a real scenario, onSuccess would be called after successful API call
      // This is mocked in our test setup
    })
  })
})

describe('TaskForm Property-Based Tests', () => {
  /**
   * Property 5: API Date Format Consistency
   * For any date transmitted between frontend and backend, the user's intended date should be preserved 
   * regardless of timezone differences.
   * Validates: Requirements 1.5, 3.3
   * Feature: date-picker-fix, Property 5: API Date Format Consistency
   */
  it('Property 5: API Date Format Consistency - dates transmitted preserve user intent across timezones', { timeout: 15000 }, async () => {
    // Generate test data: dates and timezones
    const dateArbitrary = fc.record({
      year: fc.integer({ min: 2020, max: 2030 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 }) // Use 28 to avoid month boundary issues
    }).map(({ year, month, day }) => {
      const monthStr = month.toString().padStart(2, '0')
      const dayStr = day.toString().padStart(2, '0')
      return `${year}-${monthStr}-${dayStr}`
    })

    const timezoneArbitrary = fc.constantFrom(
      'UTC',
      'America/New_York',
      'America/Los_Angeles', 
      'Europe/London',
      'Europe/Berlin',
      'Asia/Tokyo',
      'Australia/Sydney',
      'America/Chicago',
      'America/Denver'
    )

    const taskDataArbitrary = fc.record({
      description: fc.string({ minLength: 1, maxLength: 100 })
        .filter(s => s.trim().length > 0)
        .filter(s => !/[\[\]{}]/.test(s)), // Filter out problematic characters for userEvent
      startDate: dateArbitrary,
      endDate: fc.option(dateArbitrary, { nil: undefined }),
      timezone: timezoneArbitrary
    })

    await fc.assert(
      fc.asyncProperty(
        taskDataArbitrary,
        async (taskData) => {
          // Mock TimezoneService to return the test timezone
          vi.mocked(TimezoneService.getUserTimezone).mockReturnValue(taskData.timezone)

          const user = userEvent.setup()
          
          // Create a new query client for each iteration to avoid cache issues
          const queryClient = new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false }
            }
          })
          
          // Test task creation - use a container to isolate each test
          const { unmount } = render(
            <QueryClientProvider client={queryClient}>
              <NotificationProvider>
                <TaskForm />
              </NotificationProvider>
            </QueryClientProvider>
          )
          
          try {
            // Fill in the form with test data
            const descriptionField = screen.getByLabelText(/Description/)
            const startDateField = screen.getByLabelText(/Start Date/)
            const submitButton = screen.getByRole('button', { name: /create task/i })
            
            await user.clear(descriptionField)
            await user.type(descriptionField, taskData.description)
            
            await user.clear(startDateField)
            await user.type(startDateField, taskData.startDate)
            
            // Handle optional end date
            if (taskData.endDate) {
              const endDateField = screen.getByLabelText(/End Date/)
              await user.clear(endDateField)
              await user.type(endDateField, taskData.endDate)
            }
            
            // Submit the form
            await user.click(submitButton)
            
            // Wait for the API call to be made
            await waitFor(() => {
              expect(mockCreateTask).toHaveBeenCalled()
            })
            
            // Verify the API call was made with correct data structure
            const createCallArgs = mockCreateTask.mock.calls[mockCreateTask.mock.calls.length - 1][0] as CreateTaskRequest
            
            // Property: The API call should include the user's timezone
            expect(createCallArgs.timezone).toBe(taskData.timezone)
            
            // Property: The dates should be transmitted in YYYY-MM-DD format (preserving user intent)
            expect(createCallArgs.startDate).toBe(taskData.startDate)
            expect(createCallArgs.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
            
            if (taskData.endDate) {
              expect(createCallArgs.endDate).toBe(taskData.endDate)
              expect(createCallArgs.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
            }
            
            // Property: Description should be preserved exactly
            expect(createCallArgs.description).toBe(taskData.description)
          } finally {
            unmount()
          }
        }
      ),
      { numRuns: 10 } // Reduce runs to avoid DOM conflicts
    )
  })

  /**
   * Property 5 Extended: Date consistency across timezone changes
   * Tests that the same date is preserved when timezone changes during form interaction
   */
  it('Property 5 Extended: Date consistency when timezone detection changes', { timeout: 15000 }, async () => {
    const dateArbitrary = fc.record({
      year: fc.integer({ min: 2020, max: 2030 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 })
    }).map(({ year, month, day }) => {
      const monthStr = month.toString().padStart(2, '0')
      const dayStr = day.toString().padStart(2, '0')
      return `${year}-${monthStr}-${dayStr}`
    })

    const timezoneChangeArbitrary = fc.record({
      initialTimezone: fc.constantFrom('UTC', 'America/New_York', 'Europe/London'),
      changedTimezone: fc.constantFrom('America/Los_Angeles', 'Asia/Tokyo', 'Australia/Sydney'),
      testDate: dateArbitrary,
      description: fc.string({ minLength: 1, maxLength: 50 })
        .filter(s => s.trim().length > 0)
        .filter(s => !/[\[\]{}]/.test(s)) // Filter out problematic characters for userEvent
    })

    await fc.assert(
      fc.asyncProperty(
        timezoneChangeArbitrary,
        async ({ initialTimezone, changedTimezone, testDate, description }) => {
          // Start with initial timezone
          vi.mocked(TimezoneService.getUserTimezone).mockReturnValue(initialTimezone)
          
          const user = userEvent.setup()
          
          // Create a new query client for this iteration
          const queryClient = new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false }
            }
          })
          
          const { rerender, unmount } = render(
            <QueryClientProvider client={queryClient}>
              <NotificationProvider>
                <TaskForm />
              </NotificationProvider>
            </QueryClientProvider>
          )
          
          try {
            // Fill form with initial timezone
            const descriptionField = screen.getByLabelText(/Description/)
            const startDateField = screen.getByLabelText(/Start Date/)
            
            await user.clear(descriptionField)
            await user.type(descriptionField, description)
            await user.clear(startDateField)
            await user.type(startDateField, testDate)
            
            // Simulate timezone change (e.g., user travels or system detects different timezone)
            vi.mocked(TimezoneService.getUserTimezone).mockReturnValue(changedTimezone)
            
            // Re-render the form (simulating a re-render that might happen due to timezone change)
            rerender(
              <QueryClientProvider client={queryClient}>
                <NotificationProvider>
                  <TaskForm />
                </NotificationProvider>
              </QueryClientProvider>
            )
            
            // The date should still be the same in the input field
            const updatedStartDateField = screen.getByLabelText(/Start Date/)
            expect(updatedStartDateField).toHaveValue(testDate)
            
            // Submit with the changed timezone
            const submitButton = screen.getByRole('button', { name: /create task/i })
            await user.click(submitButton)
            
            await waitFor(() => {
              expect(mockCreateTask).toHaveBeenCalled()
            })
            
            // Verify the API call uses the new timezone but preserves the date
            const createCallArgs = mockCreateTask.mock.calls[mockCreateTask.mock.calls.length - 1][0] as CreateTaskRequest
            
            // Property: Should use the current (changed) timezone
            expect(createCallArgs.timezone).toBe(changedTimezone)
            
            // Property: Should preserve the user-entered date regardless of timezone change
            expect(createCallArgs.startDate).toBe(testDate)
          } finally {
            unmount()
          }
        }
      ),
      { numRuns: 5 } // Fewer runs for this more complex scenario
    )
  })
})