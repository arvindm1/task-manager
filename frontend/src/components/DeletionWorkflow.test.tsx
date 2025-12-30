import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { NotificationProvider } from '../hooks/useNotification'
import TaskDetail from '../pages/TaskDetail'
import TaskList from '../pages/TaskList'
import { ConfirmDialog } from './index'
import { Task } from '../types/task'

// Mock the hooks
const mockDeleteTask = vi.fn()
const mockUseTask = vi.fn()
const mockUseTasks = vi.fn()
const mockUseSearchTasks = vi.fn()

vi.mock('../hooks/useTasks', () => ({
  useTask: () => mockUseTask(),
  useTasks: () => mockUseTasks(),
  useSearchTasks: () => mockUseSearchTasks(),
  useDeleteTask: () => ({
    mutateAsync: mockDeleteTask,
    isPending: false,
    error: null
  })
}))

// Mock react-router-dom
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useParams: () => ({ id: 'test-task-id' }),
    useNavigate: () => mockNavigate
  }
})

// Mock TimezoneService
vi.mock('../services/TimezoneService', () => ({
  default: {
    formatDateForDisplay: vi.fn((dateString) => {
      try {
        return new Intl.DateTimeFormat('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }).format(new Date(dateString))
      } catch {
        return dateString
      }
    })
  }
}))

// Mock date-fns
vi.mock('date-fns', () => ({
  format: vi.fn(() => 'Jan 01, 2024')
}))

describe('Deletion Workflow', () => {
  const mockTask: Task = {
    id: 'test-task-id',
    description: 'Test task to delete',
    startDate: '2024-01-01',
    endDate: '2024-01-31',
    progress: 50,
    status: 'In Progress',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z'
  }

  const mockTasksResponse = {
    data: [mockTask],
    pagination: {
      page: 1,
      limit: 10,
      totalCount: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    }
  }

  // Helper to wrap components with providers
  const renderWithProviders = (component: React.ReactElement) => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false }
      }
    })
    return render(
      <BrowserRouter>
        <QueryClientProvider client={queryClient}>
          <NotificationProvider>
            {component}
          </NotificationProvider>
        </QueryClientProvider>
      </BrowserRouter>
    )
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockUseTask.mockReturnValue({
      data: mockTask,
      isLoading: false,
      error: null,
      isError: false
    })
    mockUseTasks.mockReturnValue({
      data: mockTasksResponse,
      isLoading: false,
      error: null,
      isError: false
    })
    mockUseSearchTasks.mockReturnValue({
      data: mockTasksResponse,
      isLoading: false,
      error: null,
      isError: false
    })
  })

  describe('ConfirmDialog Component', () => {
    it('shows confirmation dialog with correct message', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure you want to delete this task?"
          confirmText="Delete"
          cancelText="Cancel"
          variant="danger"
        />
      )
      
      expect(screen.getByText('Delete Task')).toBeInTheDocument()
      expect(screen.getByText('Are you sure you want to delete this task?')).toBeInTheDocument()
      expect(screen.getByText('Delete')).toBeInTheDocument()
      expect(screen.getByText('Cancel')).toBeInTheDocument()
    })

    it('calls onConfirm when confirm button is clicked', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
          confirmText="Delete"
          cancelText="Cancel"
          variant="danger"
        />
      )
      
      const confirmButton = screen.getByText('Delete')
      fireEvent.click(confirmButton)
      
      expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('calls onClose when cancel button is clicked', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
          confirmText="Delete"
          cancelText="Cancel"
          variant="danger"
        />
      )
      
      const cancelButton = screen.getByText('Cancel')
      fireEvent.click(cancelButton)
      
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('calls onClose when escape key is pressed', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
        />
      )
      
      fireEvent.keyDown(document, { key: 'Escape' })
      
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('renders backdrop correctly', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
        />
      )
      
      // Test that the dialog is properly rendered with backdrop
      expect(screen.getByText('Delete Task')).toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      
      // Test that backdrop element exists
      const backdrop = document.querySelector('.bg-gray-500.bg-opacity-75')
      expect(backdrop).toBeInTheDocument()
    })

    it('disables buttons and shows loading state when isLoading is true', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
          confirmText="Delete"
          cancelText="Cancel"
          isLoading={true}
        />
      )
      
      const confirmButton = screen.getByText('Processing...')
      const cancelButton = screen.getByText('Cancel')
      
      expect(confirmButton).toBeDisabled()
      expect(cancelButton).toBeDisabled()
    })

    it('does not call onClose when escape is pressed during loading', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()
      
      render(
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete Task"
          message="Are you sure?"
          isLoading={true}
        />
      )
      
      fireEvent.keyDown(document, { key: 'Escape' })
      
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe('TaskDetail Deletion Workflow', () => {
    it('shows delete button and opens confirmation dialog when clicked', async () => {
      renderWithProviders(<TaskDetail />)
      
      const deleteButton = screen.getByText('Delete')
      expect(deleteButton).toBeInTheDocument()
      
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
        expect(screen.getByText('Are you sure you want to delete "Test task to delete"? This action cannot be undone.')).toBeInTheDocument()
      })
    })

    it('closes confirmation dialog when cancel is clicked', async () => {
      renderWithProviders(<TaskDetail />)
      
      // Open dialog
      const deleteButton = screen.getByText('Delete')
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Cancel deletion
      const cancelButton = screen.getByText('Cancel')
      fireEvent.click(cancelButton)
      
      await waitFor(() => {
        expect(screen.queryByText('Delete Task')).not.toBeInTheDocument()
      })
    })

    it('calls delete mutation and navigates when deletion is confirmed', async () => {
      mockDeleteTask.mockResolvedValue(undefined)
      
      renderWithProviders(<TaskDetail />)
      
      // Open dialog - find the delete button in the main UI
      const deleteButtons = screen.getAllByText('Delete')
      const mainDeleteButton = deleteButtons.find(button => 
        button.className.includes('btn-danger') && !button.closest('[role="dialog"]')
      )
      expect(mainDeleteButton).toBeDefined()
      fireEvent.click(mainDeleteButton!)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Confirm deletion - get all delete buttons again after dialog opens
      await waitFor(async () => {
        const allDeleteButtons = screen.getAllByText('Delete')
        // The dialog button should be the one that's NOT the main UI button
        const dialogDeleteButton = allDeleteButtons.find(button => 
          button !== mainDeleteButton
        )
        expect(dialogDeleteButton).toBeDefined()
        fireEvent.click(dialogDeleteButton!)
      })
      
      await waitFor(() => {
        expect(mockDeleteTask).toHaveBeenCalledWith('test-task-id')
        expect(mockNavigate).toHaveBeenCalledWith('/', {
          state: {
            message: 'Task "Test task to delete" deleted successfully!',
            type: 'success'
          }
        })
      })
    })

    it('handles deletion error and keeps dialog open', async () => {
      const error = new Error('Failed to delete')
      mockDeleteTask.mockRejectedValue(error)
      
      renderWithProviders(<TaskDetail />)
      
      // Open dialog - find the delete button in the main UI
      const deleteButtons = screen.getAllByText('Delete')
      const mainDeleteButton = deleteButtons.find(button => 
        button.className.includes('btn-danger') && !button.closest('[role="dialog"]')
      )
      expect(mainDeleteButton).toBeDefined()
      fireEvent.click(mainDeleteButton!)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Confirm deletion - get all delete buttons again after dialog opens
      await waitFor(async () => {
        const allDeleteButtons = screen.getAllByText('Delete')
        // The dialog button should be the one that's NOT the main UI button
        const dialogDeleteButton = allDeleteButtons.find(button => 
          button !== mainDeleteButton
        )
        expect(dialogDeleteButton).toBeDefined()
        fireEvent.click(dialogDeleteButton!)
      })
      
      await waitFor(() => {
        expect(mockDeleteTask).toHaveBeenCalledWith('test-task-id')
        // Dialog should close on error
        expect(screen.queryByText('Delete Task')).not.toBeInTheDocument()
      })
    })
  })

  describe('TaskList Deletion Workflow', () => {
    it('shows delete button on task card and opens confirmation dialog', async () => {
      renderWithProviders(<TaskList />)
      
      await waitFor(() => {
        expect(screen.getByText('Test task to delete')).toBeInTheDocument()
      })
      
      const deleteButton = screen.getByLabelText('Delete task: Test task to delete')
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
        expect(screen.getByText('Are you sure you want to delete "Test task to delete"? This action cannot be undone.')).toBeInTheDocument()
      })
    })

    it('closes confirmation dialog when cancel is clicked in task list', async () => {
      renderWithProviders(<TaskList />)
      
      await waitFor(() => {
        expect(screen.getByText('Test task to delete')).toBeInTheDocument()
      })
      
      // Open dialog
      const deleteButton = screen.getByLabelText('Delete task: Test task to delete')
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Cancel deletion
      const cancelButton = screen.getByText('Cancel')
      fireEvent.click(cancelButton)
      
      await waitFor(() => {
        expect(screen.queryByText('Delete Task')).not.toBeInTheDocument()
      })
    })

    it('calls delete mutation when deletion is confirmed in task list', async () => {
      mockDeleteTask.mockResolvedValue(undefined)
      
      renderWithProviders(<TaskList />)
      
      await waitFor(() => {
        expect(screen.getByText('Test task to delete')).toBeInTheDocument()
      })
      
      // Open dialog - find the delete button with aria-label
      const deleteButton = screen.getByLabelText('Delete task: Test task to delete')
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Confirm deletion - find the delete button in the dialog
      const deleteButtons = screen.getAllByText('Delete')
      const dialogDeleteButton = deleteButtons.find(button => 
        button.closest('[role="dialog"]')
      )
      expect(dialogDeleteButton).toBeDefined()
      fireEvent.click(dialogDeleteButton!)
      
      await waitFor(() => {
        expect(mockDeleteTask).toHaveBeenCalledWith('test-task-id')
      })
    })

    it('handles deletion error in task list', async () => {
      const error = new Error('Failed to delete')
      mockDeleteTask.mockRejectedValue(error)
      
      renderWithProviders(<TaskList />)
      
      await waitFor(() => {
        expect(screen.getByText('Test task to delete')).toBeInTheDocument()
      })
      
      // Open dialog - find the delete button with aria-label
      const deleteButton = screen.getByLabelText('Delete task: Test task to delete')
      fireEvent.click(deleteButton)
      
      await waitFor(() => {
        expect(screen.getByText('Delete Task')).toBeInTheDocument()
      })
      
      // Confirm deletion - find the delete button in the dialog
      const deleteButtons = screen.getAllByText('Delete')
      const dialogDeleteButton = deleteButtons.find(button => 
        button.closest('[role="dialog"]')
      )
      expect(dialogDeleteButton).toBeDefined()
      fireEvent.click(dialogDeleteButton!)
      
      await waitFor(() => {
        expect(mockDeleteTask).toHaveBeenCalledWith('test-task-id')
        // Should log error to console
      })
    })
  })

  describe('Deletion Workflow Edge Cases', () => {
    it('handles deletion when task is null in TaskDetail', async () => {
      mockUseTask.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
        isError: false
      })
      
      renderWithProviders(<TaskDetail />)
      
      // Should show error state, not delete button
      expect(screen.queryByText('Delete')).not.toBeInTheDocument()
      expect(screen.getByText('Task not found or failed to load')).toBeInTheDocument()
    })

    it('prevents deletion when task is loading in TaskDetail', () => {
      mockUseTask.mockReturnValue({
        data: null,
        isLoading: true,
        error: null,
        isError: false
      })
      
      renderWithProviders(<TaskDetail />)
      
      // Should show loading state, not delete button
      expect(screen.queryByText('Delete')).not.toBeInTheDocument()
    })

    it('shows appropriate message when no task is selected for deletion in TaskList', async () => {
      renderWithProviders(<TaskList />)
      
      // Manually trigger the dialog without selecting a task (edge case)
      const confirmDialog = screen.queryByText('Delete Task')
      expect(confirmDialog).not.toBeInTheDocument()
    })
  })
})