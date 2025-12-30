import React from 'react'
import { useNavigate } from 'react-router-dom'
import TaskForm from '../components/TaskForm'
import type { Task } from '../types/task'
import { ChevronRightIcon } from '@heroicons/react/24/outline'

const CreateTask: React.FC = () => {
  const navigate = useNavigate()

  const handleSuccess = (task: Task) => {
    // Navigate back to task list after successful creation
    navigate('/', { 
      state: { 
        message: `Task "${task.description}" created successfully!`,
        type: 'success'
      }
    })
  }

  const handleCancel = () => {
    // Navigate back to task list
    navigate('/')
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
                <span className="ml-2 md:ml-4 text-sm font-medium text-gray-500">
                  Create Task
                </span>
              </div>
            </li>
          </ol>
        </nav>
      </div>

      <TaskForm
        onSuccess={handleSuccess}
        onCancel={handleCancel}
      />
    </div>
  )
}

export default CreateTask