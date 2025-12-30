import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useTask, useDeleteTask } from '../hooks/useTasks'
import { ConfirmDialog, ProgressBar, StatusBadge } from '../components'
import timezoneService from '../services/TimezoneService'

const TaskDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  
  const { data: task, isLoading, error, isError } = useTask(id!)
  const deleteTaskMutation = useDeleteTask()

  const handleEdit = () => {
    navigate(`/tasks/${id}/edit`)
  }

  const handleDeleteClick = () => {
    setIsDeleteDialogOpen(true)
  }

  const handleDeleteCancel = () => {
    setIsDeleteDialogOpen(false)
  }

  const handleDeleteConfirm = async () => {
    if (!task) return

    try {
      await deleteTaskMutation.mutateAsync(task.id)
      navigate('/', { 
        state: { 
          message: `Task "${task.description}" deleted successfully!`,
          type: 'success'
        }
      })
    } catch (error) {
      console.error('Failed to delete task:', error)
      setIsDeleteDialogOpen(false)
    }
  }

  const formatDate = (dateString: string) => {
    // Use TimezoneService to format the date for display
    return timezoneService.formatDateForDisplay(dateString)
  }

  const formatDateTime = (dateString: string) => {
    // Use TimezoneService for timezone-aware timestamp formatting
    return timezoneService.formatTimestampForDisplay(dateString)
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white shadow rounded-lg p-6">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-3/4 mb-6"></div>
            <div className="space-y-4">
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              <div className="h-20 bg-gray-200 rounded"></div>
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (isError || !task) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white shadow rounded-lg p-6">
          <div className="text-center py-8">
            <div className="text-red-500 text-lg mb-2">⚠️ Error Loading Task</div>
            <p className="text-gray-600 mb-4">
              {error instanceof Error ? error.message : 'Task not found or failed to load'}
            </p>
            <div className="space-x-4">
              <button 
                onClick={() => window.location.reload()} 
                className="btn-secondary"
              >
                Retry
              </button>
              <button 
                onClick={() => navigate('/')} 
                className="btn-primary"
              >
                Back to Tasks
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <nav className="flex" aria-label="Breadcrumb">
        <ol className="flex items-center space-x-4">
          <li>
            <div>
              <a href="/" className="text-gray-400 hover:text-gray-500">
                Tasks
              </a>
            </div>
          </li>
          <li>
            <div className="flex items-center">
              <svg
                className="flex-shrink-0 h-5 w-5 text-gray-300"
                xmlns="http://www.w3.org/2000/svg"
                fill="currentColor"
                viewBox="0 0 20 20"
                aria-hidden="true"
              >
                <path d="M5.555 17.776l8-16 .894.448-8 16-.894-.448z" />
              </svg>
              <span className="ml-4 text-sm font-medium text-gray-500 truncate">
                {task.description}
              </span>
            </div>
          </li>
        </ol>
      </nav>

      {/* Task Details */}
      <div className="bg-white shadow rounded-lg">
        <div className="px-6 py-8">
          {/* Header */}
          <div className="flex items-start justify-between mb-8">
            <div className="flex-1 min-w-0">
              <h1 className="text-3xl font-bold text-gray-900 break-words">
                {task.description}
              </h1>
              <div className="mt-4 flex items-center space-x-6">
                <StatusBadge status={task.status} size="lg" />
                <div className="text-sm text-gray-500">
                  Created {formatDateTime(task.createdAt)}
                </div>
                {task.updatedAt !== task.createdAt && (
                  <div className="text-sm text-gray-500">
                    Updated {formatDateTime(task.updatedAt)}
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex items-center space-x-3 ml-6">
              <button
                onClick={handleEdit}
                className="btn-secondary"
              >
                Edit Task
              </button>
              <button
                onClick={handleDeleteClick}
                className="btn-danger"
              >
                Delete
              </button>
            </div>
          </div>

          {/* Task Information Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Dates */}
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-medium text-gray-900 mb-4">Dates</h3>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-gray-700">Start Date:</span>
                    <span className="text-sm text-gray-900">{formatDate(task.startDate)}</span>
                  </div>
                  {task.endDate && (
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-700">End Date:</span>
                      <span className="text-sm text-gray-900">{formatDate(task.endDate)}</span>
                    </div>
                  )}
                  {task.endDate && (
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-700">Duration:</span>
                      <span className="text-sm text-gray-900">
                        {Math.ceil((new Date(task.endDate + 'T00:00:00').getTime() - new Date(task.startDate + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24))} days
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Progress */}
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-medium text-gray-900 mb-4">Progress</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Completion:</span>
                    <span className="text-lg font-semibold text-gray-900">{task.progress}%</span>
                  </div>
                  <ProgressBar progress={task.progress} size="lg" />
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Status:</span>
                    <StatusBadge status={task.status} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Task ID (for debugging/reference) */}
          <div className="mt-8 pt-6 border-t border-gray-200">
            <div className="text-xs text-gray-400">
              Task ID: {task.id}
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        title="Delete Task"
        message={`Are you sure you want to delete "${task.description}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteTaskMutation.isPending}
      />

      {/* Error display for delete operation */}
      {deleteTaskMutation.error && (
        <div className="fixed bottom-4 right-4 bg-red-50 border border-red-200 rounded-md p-4 shadow-lg">
          <p className="text-sm text-red-600">
            Failed to delete task. Please try again.
          </p>
        </div>
      )}
    </div>
  )
}

export default TaskDetail