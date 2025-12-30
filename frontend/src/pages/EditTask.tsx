import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useTask } from '../hooks/useTasks'
import TaskForm from '../components/TaskForm'
import type { Task } from '../types/task'
import { ChevronRightIcon } from '@heroicons/react/24/outline'

const EditTask: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  
  const { data: task, isLoading, error, isError } = useTask(id!)

  const handleSuccess = (updatedTask: Task) => {
    // Navigate back to task list after successful update
    navigate('/', { 
      state: { 
        message: `Task "${updatedTask.description}" updated successfully!`,
        type: 'success'
      }
    })
  }

  const handleCancel = () => {
    // Navigate back to task list
    navigate('/')
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white shadow rounded-lg p-4 md:p-6">
          <div className="animate-pulse" role="status" aria-label="Loading task">
            <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
            <div className="space-y-4">
              <div className="h-4 bg-gray-200 rounded w-3/4"></div>
              <div className="h-10 bg-gray-200 rounded"></div>
              <div className="h-10 bg-gray-200 rounded"></div>
              <div className="h-10 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (isError || !task) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white shadow rounded-lg p-4 md:p-6">
          <div className="text-center py-8">
            <div className="text-red-500 text-lg mb-2" role="img" aria-label="Error">⚠️</div>
            <h2 className="text-lg font-medium text-red-600 mb-2">Error Loading Task</h2>
            <p className="text-gray-600 mb-4">
              {error instanceof Error ? error.message : 'Task not found or failed to load'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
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
    <div className="max-w-4xl mx-auto">
      <div className="mb-4 md:mb-6">
        <nav className="flex" aria-label="Breadcrumb">
          <ol className="flex items-center space-x-2 md:space-x-4">
            <li>
              <div>
                <a 
                  href="/" 
                  className="text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded-sm transition-colors duration-200"
                >
                  Tasks
                </a>
              </div>
            </li>
            <li>
              <div className="flex items-center">
                <ChevronRightIcon
                  className="flex-shrink-0 h-4 w-4 md:h-5 md:w-5 text-gray-300"
                  aria-hidden="true"
                />
                <span className="ml-2 md:ml-4 text-sm font-medium text-gray-500 break-words">
                  Edit: {task.description.length > 50 
                    ? `${task.description.substring(0, 50)}...` 
                    : task.description
                  }
                </span>
              </div>
            </li>
          </ol>
        </nav>
      </div>

      <TaskForm
        task={task}
        onSuccess={handleSuccess}
        onCancel={handleCancel}
      />
    </div>
  )
}

export default EditTask