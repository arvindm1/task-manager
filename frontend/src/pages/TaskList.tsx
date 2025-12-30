import React, { useState } from 'react'
import { useTasks, useDeleteTask, useSearchTasks } from '../hooks/useTasks'
import { TaskCard, ConfirmDialog, SearchBar } from '../components'
import type { SearchTasksRequest, TaskStatus, Task } from '../types/task'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'

const TaskList: React.FC = () => {
  const [currentPage, setCurrentPage] = useState(1)
  const [sortBy, setSortBy] = useState<string>('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('')
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [searchParams, setSearchParams] = useState<SearchTasksRequest>({})
  const [isSearchActive, setIsSearchActive] = useState(false)
  const itemsPerPage = 10

  // Build query parameters for regular task list
  const listQueryParams: SearchTasksRequest = {
    page: currentPage,
    limit: itemsPerPage,
    sortBy,
    sortOrder,
    ...(statusFilter && { status: statusFilter }),
  }

  // Build query parameters for search
  const searchQueryParams: SearchTasksRequest = {
    ...searchParams,
    page: currentPage,
    limit: itemsPerPage,
    sortBy,
    sortOrder,
  }

  // Use appropriate query based on whether search is active
  const { 
    data: taskResponse, 
    isLoading, 
    error, 
    isError 
  } = isSearchActive 
    ? useSearchTasks(searchQueryParams)
    : useTasks(listQueryParams)

  const deleteTaskMutation = useDeleteTask()

  // Extract tasks and pagination from response
  const tasks = taskResponse?.data || []
  const pagination = taskResponse?.pagination

  const handleSearch = (params: SearchTasksRequest) => {
    setSearchParams(params)
    setIsSearchActive(!!(params.query || params.status || params.startDateFrom || params.endDateFrom))
    setCurrentPage(1) // Reset to first page when searching
  }

  const handleSortChange = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('asc')
    }
    setCurrentPage(1) // Reset to first page when sorting changes
  }

  const handleStatusFilterChange = (status: TaskStatus | '') => {
    setStatusFilter(status)
    setCurrentPage(1) // Reset to first page when filter changes
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    // Focus the main content area after page change for screen readers
    const mainContent = document.getElementById('task-list-content')
    if (mainContent) {
      mainContent.focus()
    }
  }

  const handleDeleteClick = (task: Task) => {
    setTaskToDelete(task)
    setIsDeleteDialogOpen(true)
  }

  const handleDeleteCancel = () => {
    setTaskToDelete(null)
    setIsDeleteDialogOpen(false)
  }

  const handleDeleteConfirm = async () => {
    if (!taskToDelete) return

    try {
      await deleteTaskMutation.mutateAsync(taskToDelete.id)
      setTaskToDelete(null)
      setIsDeleteDialogOpen(false)
    } catch (error) {
      // Error handling is managed by React Query and will be shown in the UI
      console.error('Failed to delete task:', error)
    }
  }

  const getSortIcon = (field: string) => {
    if (sortBy !== field) return '↕️'
    return sortOrder === 'asc' ? '↑' : '↓'
  }

  if (isLoading) {
    return (
      <div className="space-y-4 md:space-y-6">
        {/* Search bar skeleton */}
        <section className="bg-white shadow rounded-lg p-4 md:p-6" aria-label="Search">
          <div className="animate-pulse">
            <div className="h-10 bg-gray-200 rounded w-full"></div>
          </div>
        </section>
        
        {/* Task list skeleton */}
        <section className="bg-white shadow rounded-lg" aria-label="Loading tasks">
          <div className="px-4 py-5 sm:p-6">
            <div className="animate-pulse">
              <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-20 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-4 md:space-y-6">
        {/* Search bar - still functional during error */}
        <section className="bg-white shadow rounded-lg p-4 md:p-6" aria-label="Search">
          <SearchBar onSearch={handleSearch} />
        </section>
        
        {/* Error display */}
        <section className="bg-white shadow rounded-lg" aria-label="Error">
          <div className="px-4 py-5 sm:p-6">
            <div className="text-center py-8">
              <div className="text-red-500 text-lg mb-2" role="img" aria-label="Error">⚠️</div>
              <h2 className="text-lg font-medium text-red-600 mb-2">Error Loading Tasks</h2>
              <p className="text-gray-600 mb-4">
                {error instanceof Error ? error.message : 'Failed to load tasks'}
              </p>
              <button 
                onClick={() => window.location.reload()} 
                className="btn-primary"
              >
                Retry
              </button>
            </div>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Search Bar */}
      <section className="bg-white shadow rounded-lg p-4 md:p-6" aria-label="Search and filter tasks">
        <SearchBar 
          onSearch={handleSearch}
          placeholder="Search tasks by description..."
        />
      </section>

      {/* Header and Controls */}
      <section className="bg-white shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-gray-900">
                {isSearchActive ? 'Search Results' : 'Tasks'}
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                {pagination?.totalCount || 0} task{(pagination?.totalCount || 0) !== 1 ? 's' : ''}
                {pagination && pagination.totalPages > 1 && (
                  <span className="ml-2">
                    (Page {pagination.page} of {pagination.totalPages})
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Filters and Sorting - only show if not in search mode */}
          {!isSearchActive && (
            <div className="flex flex-col lg:flex-row gap-4 mb-6">
              {/* Status Filter */}
              <div className="flex items-center space-x-2">
                <label htmlFor="status-filter" className="text-sm font-medium text-gray-700 whitespace-nowrap">
                  Status:
                </label>
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => handleStatusFilterChange(e.target.value as TaskStatus | '')}
                  className="border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 min-w-0"
                >
                  <option value="">All Statuses</option>
                  <option value="Not Started">Not Started</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="On Hold">On Hold</option>
                </select>
              </div>

              {/* Sort Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-gray-700 whitespace-nowrap">Sort by:</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleSortChange('createdAt')}
                    className={`px-3 py-1 text-sm rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
                      sortBy === 'createdAt'
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                    aria-pressed={sortBy === 'createdAt'}
                  >
                    Created {getSortIcon('createdAt')}
                  </button>
                  <button
                    onClick={() => handleSortChange('startDate')}
                    className={`px-3 py-1 text-sm rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
                      sortBy === 'startDate'
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                    aria-pressed={sortBy === 'startDate'}
                  >
                    Start Date {getSortIcon('startDate')}
                  </button>
                  <button
                    onClick={() => handleSortChange('progress')}
                    className={`px-3 py-1 text-sm rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
                      sortBy === 'progress'
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                    aria-pressed={sortBy === 'progress'}
                  >
                    Progress {getSortIcon('progress')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Task List */}
      <section 
        id="task-list-content"
        className="space-y-4"
        aria-label="Task list"
        tabIndex={-1}
      >
        {tasks.length === 0 ? (
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-12 text-center">
              <div className="text-gray-400 text-6xl mb-4" role="img" aria-label="No tasks">📝</div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                {isSearchActive ? 'No tasks found' : 'No tasks yet'}
              </h3>
              <p className="text-gray-500 mb-6">
                {isSearchActive 
                  ? 'Try adjusting your search criteria or filters.'
                  : statusFilter 
                    ? `No tasks with status "${statusFilter}" found.`
                    : 'Get started by creating your first task.'
                }
              </p>
              <a 
                href="/tasks/new" 
                className="btn-primary"
                aria-label="Create your first task"
              >
                Create Task
              </a>
            </div>
          </div>
        ) : (
          tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onEdit={(task) => {
                // Navigate to edit page
                window.location.href = `/tasks/${task.id}/edit`
              }}
              onDelete={handleDeleteClick}
            />
          ))
        )}
      </section>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <nav className="bg-white shadow rounded-lg" aria-label="Pagination">
          <div className="px-4 py-3 flex flex-col sm:flex-row items-center justify-between border-t border-gray-200 gap-4">
            <div className="flex items-center order-2 sm:order-1">
              <p className="text-sm text-gray-700 text-center sm:text-left">
                Showing <span className="font-medium">{((pagination.page - 1) * pagination.limit) + 1}</span> to{' '}
                <span className="font-medium">
                  {Math.min(pagination.page * pagination.limit, pagination.totalCount)}
                </span> of{' '}
                <span className="font-medium">{pagination.totalCount}</span> results
              </p>
            </div>
            
            <div className="flex items-center space-x-2 order-1 sm:order-2">
              <button
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={!pagination.hasPreviousPage}
                className="inline-flex items-center px-3 py-2 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 min-h-[44px] touch-manipulation"
                aria-label="Go to previous page"
              >
                <ChevronLeftIcon className="h-4 w-4 mr-1" aria-hidden="true" />
                Previous
              </button>
              
              <span 
                className="px-3 py-2 text-sm bg-primary-100 text-primary-700 rounded-md min-h-[44px] flex items-center"
                aria-current="page"
                aria-label={`Current page ${pagination.page} of ${pagination.totalPages}`}
              >
                {pagination.page}
              </span>
              
              <button
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={!pagination.hasNextPage}
                className="inline-flex items-center px-3 py-2 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 min-h-[44px] touch-manipulation"
                aria-label="Go to next page"
              >
                Next
                <ChevronRightIcon className="h-4 w-4 ml-1" aria-hidden="true" />
              </button>
            </div>
          </div>
        </nav>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        title="Delete Task"
        message={
          taskToDelete
            ? `Are you sure you want to delete "${taskToDelete.description}"? This action cannot be undone.`
            : 'Are you sure you want to delete this task?'
        }
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteTaskMutation.isPending}
      />

      {/* Error display for delete operation */}
      {deleteTaskMutation.error && (
        <div 
          className="fixed bottom-4 right-4 bg-red-50 border border-red-200 rounded-md p-4 shadow-lg z-50"
          role="alert"
          aria-live="assertive"
        >
          <p className="text-sm text-red-600">
            Failed to delete task. Please try again.
          </p>
        </div>
      )}
    </div>
  )
}

export default TaskList