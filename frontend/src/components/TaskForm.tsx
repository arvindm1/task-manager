import React, { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Task, TaskStatus, CreateTaskRequest, UpdateTaskRequest } from '../types/task'
import { useCreateTask, useUpdateTask } from '../hooks/useTasks'
import { useNotification } from '../hooks/useNotification'
import DatePicker from './DatePicker'
import StatusBadge from './StatusBadge'
import timezoneService from '../services/TimezoneService'

interface TaskFormData {
  description: string
  startDate: string
  endDate?: string
  progress: number
  status: TaskStatus
}

interface TaskFormProps {
  task?: Task // If provided, form is in edit mode
  onSuccess?: (task: Task) => void
  onCancel?: () => void
  className?: string
}

const TaskForm: React.FC<TaskFormProps> = ({
  task,
  onSuccess,
  onCancel,
  className = ''
}) => {
  const isEditMode = !!task
  const createTaskMutation = useCreateTask()
  const updateTaskMutation = useUpdateTask()
  const { showSuccess, showError } = useNotification()

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
    reset
  } = useForm<TaskFormData>({
    defaultValues: {
      description: '',
      startDate: timezoneService.getCurrentDate(),
      endDate: '',
      progress: 0,
      status: 'Not Started'
    }
  })

  // Watch progress to automatically update status
  const watchedProgress = watch('progress')
  const watchedStatus = watch('status')

  // Auto-update status based on progress
  useEffect(() => {
    const progress = Number(watchedProgress)
    if (progress === 100 && watchedStatus !== 'Completed') {
      setValue('status', 'Completed')
    } else if (progress > 0 && progress < 100 && watchedStatus === 'Not Started') {
      setValue('status', 'In Progress')
    }
  }, [watchedProgress, watchedStatus, setValue])

  // Initialize form with task data in edit mode
  useEffect(() => {
    if (isEditMode && task) {
      reset({
        description: task.description,
        startDate: task.startDate, // Already in YYYY-MM-DD format
        endDate: task.endDate || '',
        progress: task.progress,
        status: task.status
      })
    }
  }, [isEditMode, task, reset])

  const onSubmit = async (data: TaskFormData) => {
    try {
      const userTimezone = timezoneService.getUserTimezone()
      
      if (isEditMode && task) {
        // Update existing task
        const updateData: UpdateTaskRequest = {
          description: data.description,
          startDate: data.startDate, // Send as YYYY-MM-DD format
          endDate: data.endDate && data.endDate.trim() !== '' ? data.endDate : undefined,
          progress: Number(data.progress),
          status: data.status,
          timezone: userTimezone // Include user's timezone
        }
        
        const updatedTask = await updateTaskMutation.mutateAsync({
          id: task.id,
          data: updateData
        })
        
        showSuccess(`Task "${updatedTask.description}" updated successfully!`)
        onSuccess?.(updatedTask)
      } else {
        // Create new task
        const createData: CreateTaskRequest = {
          description: data.description,
          startDate: data.startDate, // Send as YYYY-MM-DD format
          endDate: data.endDate && data.endDate.trim() !== '' ? data.endDate : undefined,
          timezone: userTimezone // Include user's timezone
        }
        
        const newTask = await createTaskMutation.mutateAsync(createData)
        showSuccess(`Task "${newTask.description}" created successfully!`)
        onSuccess?.(newTask)
      }
    } catch (error) {
      console.error('Failed to save task:', error)
      const errorMessage = error instanceof Error ? error.message : 'Failed to save task'
      showError(errorMessage)
    }
  }

  const statusOptions: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'On Hold']

  return (
    <div className={`card p-4 md:p-6 ${className}`}>
      <div className="mb-6">
        <h2 className="text-xl md:text-2xl font-semibold text-gray-900">
          {isEditMode ? 'Edit Task' : 'Create New Task'}
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          {isEditMode 
            ? 'Update the task details below.' 
            : 'Fill in the details to create a new task.'
          }
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        {/* Description Field */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
            Description <span className="text-red-500" aria-label="required">*</span>
          </label>
          <textarea
            id="description"
            rows={3}
            className={`input-field ${errors.description ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : ''}`}
            placeholder="Enter task description..."
            aria-describedby={errors.description ? 'description-error' : 'description-help'}
            aria-invalid={errors.description ? 'true' : 'false'}
            {...register('description', {
              required: 'Description is required',
              minLength: {
                value: 1,
                message: 'Description must be at least 1 character'
              },
              maxLength: {
                value: 500,
                message: 'Description must be less than 500 characters'
              },
              validate: {
                notOnlyWhitespace: (value) => 
                  value.trim().length > 0 || 'Description cannot be only whitespace'
              }
            })}
          />
          {!errors.description && (
            <p id="description-help" className="mt-1 text-sm text-gray-500">
              Provide a clear description of what needs to be done.
            </p>
          )}
          {errors.description && (
            <p id="description-error" className="mt-1 text-sm text-red-600" role="alert">
              {errors.description.message}
            </p>
          )}
        </div>

        {/* Date Fields */}
        <fieldset>
          <legend className="text-sm font-medium text-gray-700 mb-3">Task Dates</legend>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            <DatePicker
              label="Start Date"
              required
              value={watch('startDate')}
              onChange={(date) => setValue('startDate', date)}
              error={errors.startDate?.message}
              min={isEditMode ? undefined : timezoneService.getCurrentDate()}
              id="start-date"
            />
            
            <DatePicker
              label="End Date"
              value={watch('endDate')}
              onChange={(date) => setValue('endDate', date)}
              error={errors.endDate?.message}
              min={watch('startDate')}
              id="end-date"
            />
          </div>
        </fieldset>

        {/* Progress and Status Fields (only in edit mode) */}
        {isEditMode && (
          <fieldset>
            <legend className="text-sm font-medium text-gray-700 mb-3">Task Progress</legend>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
              <div>
                <label htmlFor="progress" className="block text-sm font-medium text-gray-700 mb-1">
                  Progress (%)
                </label>
                <input
                  id="progress"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  className={`input-field ${errors.progress ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : ''}`}
                  aria-describedby={errors.progress ? 'progress-error' : 'progress-help'}
                  aria-invalid={errors.progress ? 'true' : 'false'}
                  {...register('progress', {
                    required: 'Progress is required',
                    min: {
                      value: 0,
                      message: 'Progress must be at least 0%'
                    },
                    max: {
                      value: 100,
                      message: 'Progress cannot exceed 100%'
                    },
                    valueAsNumber: true
                  })}
                />
                {!errors.progress && (
                  <p id="progress-help" className="mt-1 text-sm text-gray-500">
                    Enter a value between 0 and 100.
                  </p>
                )}
                {errors.progress && (
                  <p id="progress-error" className="mt-1 text-sm text-red-600" role="alert">
                    {errors.progress.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  id="status"
                  className={`input-field ${errors.status ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : ''}`}
                  aria-describedby={errors.status ? 'status-error' : 'status-help'}
                  aria-invalid={errors.status ? 'true' : 'false'}
                  {...register('status', {
                    required: 'Status is required'
                  })}
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                {!errors.status && (
                  <p id="status-help" className="mt-1 text-sm text-gray-500">
                    Status may update automatically based on progress.
                  </p>
                )}
                {errors.status && (
                  <p id="status-error" className="mt-1 text-sm text-red-600" role="alert">
                    {errors.status.message}
                  </p>
                )}
                
                {/* Status Preview */}
                <div className="mt-2" aria-label="Status preview">
                  <StatusBadge status={watch('status')} size="sm" />
                </div>
              </div>
            </div>
          </fieldset>
        )}

        {/* Form Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 sm:gap-4 pt-6 border-t border-gray-200">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary w-full sm:w-auto min-h-[44px] touch-manipulation order-2 sm:order-1"
              disabled={isSubmitting}
            >
              Cancel
            </button>
          )}
          
          <button
            type="submit"
            className="btn-primary w-full sm:w-auto min-h-[44px] touch-manipulation order-1 sm:order-2"
            disabled={isSubmitting}
            aria-describedby={isSubmitting ? 'submit-status' : undefined}
          >
            {isSubmitting 
              ? (isEditMode ? 'Updating...' : 'Creating...') 
              : (isEditMode ? 'Update Task' : 'Create Task')
            }
          </button>
          
          {isSubmitting && (
            <span id="submit-status" className="sr-only" aria-live="polite">
              {isEditMode ? 'Updating task...' : 'Creating task...'}
            </span>
          )}
        </div>
      </form>
    </div>
  )
}

export default TaskForm