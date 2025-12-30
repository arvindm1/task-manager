import React from 'react'
import { Task } from '../types/task'
import ProgressBar from './ProgressBar'
import StatusBadge from './StatusBadge'
import timezoneService from '../services/TimezoneService'
import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline'

interface TaskCardProps {
  task: Task
  onEdit?: (task: Task) => void
  onDelete?: (task: Task) => void
  className?: string
}

const TaskCard: React.FC<TaskCardProps> = ({ 
  task, 
  onEdit, 
  onDelete, 
  className = '' 
}) => {
  const formatDate = (dateString: string) => {
    // Use TimezoneService to format the date for display
    return timezoneService.formatDateForDisplay(dateString)
  }

  return (
    <article 
      className={`card p-4 md:p-6 hover:shadow-md transition-shadow duration-200 ${className}`}
      aria-labelledby={`task-title-${task.id}`}
    >
      <div className="flex flex-col space-y-4">
        {/* Task header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h3 
              id={`task-title-${task.id}`}
              className="text-lg font-medium text-gray-900 break-words"
            >
              {task.description}
            </h3>
            
            <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-sm text-gray-500">
              <div className="flex items-center">
                <span className="font-medium">Start:</span>
                <time 
                  className="ml-1" 
                  dateTime={task.startDate}
                  aria-label={`Start date: ${formatDate(task.startDate)}`}
                >
                  {formatDate(task.startDate)}
                </time>
              </div>
              
              {task.endDate && (
                <div className="flex items-center">
                  <span className="font-medium">End:</span>
                  <time 
                    className="ml-1" 
                    dateTime={task.endDate}
                    aria-label={`End date: ${formatDate(task.endDate)}`}
                  >
                    {formatDate(task.endDate)}
                  </time>
                </div>
              )}
            </div>
          </div>
          
          {/* Status badge - positioned for mobile */}
          <div className="flex-shrink-0">
            <StatusBadge status={task.status} />
          </div>
        </div>
        
        {/* Progress section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">Progress</span>
            <span className="text-sm text-gray-500" aria-label={`${task.progress} percent complete`}>
              {task.progress}%
            </span>
          </div>
          <ProgressBar 
            progress={task.progress} 
            aria-label={`Task progress: ${task.progress}%`}
          />
        </div>
        
        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 pt-2 border-t border-gray-100">
          {onEdit && (
            <button
              onClick={() => onEdit(task)}
              className="flex items-center justify-center sm:justify-start px-3 py-2 text-primary-600 hover:text-primary-700 hover:bg-primary-50 text-sm font-medium transition-colors duration-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 min-h-[44px] touch-manipulation"
              aria-label={`Edit task: ${task.description}`}
            >
              <PencilIcon className="h-4 w-4 mr-2" aria-hidden="true" />
              Edit
            </button>
          )}
          
          {onDelete && (
            <button
              onClick={() => onDelete(task)}
              className="flex items-center justify-center sm:justify-start px-3 py-2 text-red-600 hover:text-red-700 hover:bg-red-50 text-sm font-medium transition-colors duration-200 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 min-h-[44px] touch-manipulation"
              aria-label={`Delete task: ${task.description}`}
            >
              <TrashIcon className="h-4 w-4 mr-2" aria-hidden="true" />
              Delete
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default TaskCard