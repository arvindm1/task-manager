import React, { useState, useEffect, useCallback } from 'react'
import { TaskStatus, SearchTasksRequest } from '../types/task'
import DatePicker from './DatePicker'
import StatusBadge from './StatusBadge'
import timezoneService from '../services/TimezoneService'
import { MagnifyingGlassIcon, XMarkIcon, FunnelIcon } from '@heroicons/react/24/outline'

interface SearchBarProps {
  onSearch: (params: SearchTasksRequest) => void
  initialParams?: SearchTasksRequest
  className?: string
  placeholder?: string
}

const SearchBar: React.FC<SearchBarProps> = ({
  onSearch,
  initialParams = {},
  className = '',
  placeholder = 'Search tasks by description...'
}) => {
  // Search state
  const [query, setQuery] = useState(initialParams.query || '')
  const [status, setStatus] = useState<TaskStatus | ''>(initialParams.status || '')
  const [startDateFrom, setStartDateFrom] = useState(initialParams.startDateFrom || '')
  const [startDateTo, setStartDateTo] = useState(initialParams.startDateTo || '')
  const [endDateFrom, setEndDateFrom] = useState(initialParams.endDateFrom || '')
  const [endDateTo, setEndDateTo] = useState(initialParams.endDateTo || '')
  const [showFilters, setShowFilters] = useState(false)

  // Debounced search function
  const debouncedSearch = useCallback(
    debounce((searchParams: SearchTasksRequest) => {
      onSearch(searchParams)
    }, 300),
    [onSearch]
  )

  // Build search parameters
  const buildSearchParams = useCallback((): SearchTasksRequest => {
    const params: SearchTasksRequest = {}
    const userTimezone = timezoneService.getUserTimezone()
    
    if (query.trim()) params.query = query.trim()
    if (status) params.status = status
    if (startDateFrom) params.startDateFrom = startDateFrom // Send as YYYY-MM-DD
    if (startDateTo) params.startDateTo = startDateTo       // Send as YYYY-MM-DD
    if (endDateFrom) params.endDateFrom = endDateFrom       // Send as YYYY-MM-DD
    if (endDateTo) params.endDateTo = endDateTo             // Send as YYYY-MM-DD
    
    // Include timezone for date range queries
    if (startDateFrom || startDateTo || endDateFrom || endDateTo) {
      params.timezone = userTimezone
    }
    
    return params
  }, [query, status, startDateFrom, startDateTo, endDateFrom, endDateTo])

  // Trigger search when parameters change
  useEffect(() => {
    const params = buildSearchParams()
    debouncedSearch(params)
  }, [buildSearchParams, debouncedSearch])

  // Clear all filters
  const clearFilters = () => {
    setQuery('')
    setStatus('')
    setStartDateFrom('')
    setStartDateTo('')
    setEndDateFrom('')
    setEndDateTo('')
    setShowFilters(false)
  }

  // Check if any filters are active
  const hasActiveFilters = query || status || startDateFrom || startDateTo || endDateFrom || endDateTo

  const statusOptions: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'On Hold']

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Main search bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" aria-hidden="true" />
        </div>
        
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="input-field pl-10 pr-16 md:pr-20"
          placeholder={placeholder}
          aria-label="Search tasks"
          aria-describedby="search-help"
        />
        
        <div className="absolute inset-y-0 right-0 flex items-center space-x-1 md:space-x-2 pr-3">
          {/* Filter toggle button */}
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`p-2 rounded-md transition-colors duration-200 min-h-[44px] min-w-[44px] touch-manipulation focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${
              showFilters || hasActiveFilters
                ? 'text-primary-600 bg-primary-50 hover:bg-primary-100'
                : 'text-gray-400 hover:text-gray-600 hover:bg-gray-50'
            }`}
            aria-label={showFilters ? 'Hide filters' : 'Show filters'}
            aria-expanded={showFilters}
            aria-controls="advanced-filters"
          >
            <FunnelIcon className="h-5 w-5" />
          </button>
          
          {/* Clear filters button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="p-2 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors duration-200 min-h-[44px] min-w-[44px] touch-manipulation focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
              aria-label="Clear all filters"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          )}
        </div>
        
        <p id="search-help" className="sr-only">
          Type to search tasks by description. Use the filter button to access advanced search options.
        </p>
      </div>

      {/* Active filters display */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2" role="region" aria-label="Active filters">
          <span className="text-sm text-gray-500">Active filters:</span>
          
          {query && (
            <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
              Text: "{query}"
              <button
                type="button"
                onClick={() => setQuery('')}
                className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-primary-400 hover:text-primary-600 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label="Remove text filter"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {status && (
            <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
              Status: <StatusBadge status={status} size="sm" className="ml-1" />
              <button
                type="button"
                onClick={() => setStatus('')}
                className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-primary-400 hover:text-primary-600 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label="Remove status filter"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {(startDateFrom || startDateTo) && (
            <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
              Start Date: {startDateFrom || '...'} - {startDateTo || '...'}
              <button
                type="button"
                onClick={() => {
                  setStartDateFrom('')
                  setStartDateTo('')
                }}
                className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-primary-400 hover:text-primary-600 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label="Remove start date filter"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {(endDateFrom || endDateTo) && (
            <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
              End Date: {endDateFrom || '...'} - {endDateTo || '...'}
              <button
                type="button"
                onClick={() => {
                  setEndDateFrom('')
                  setEndDateTo('')
                }}
                className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-primary-400 hover:text-primary-600 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label="Remove end date filter"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Advanced filters panel */}
      {showFilters && (
        <div 
          id="advanced-filters"
          className="card p-4 md:p-6 space-y-4"
          role="region"
          aria-label="Advanced search filters"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-900">Advanced Filters</h3>
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="text-gray-400 hover:text-gray-600 p-1 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
              aria-label="Close advanced filters"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* Status filter */}
            <div>
              <label htmlFor="advanced-status-filter" className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <select
                id="advanced-status-filter"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus | '')}
                className="input-field"
                aria-describedby="status-filter-help"
              >
                <option value="">All statuses</option>
                {statusOptions.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
              <p id="status-filter-help" className="mt-1 text-xs text-gray-500">
                Filter tasks by their current status
              </p>
            </div>
          </div>
          
          {/* Date range filters */}
          <div className="space-y-4">
            <h4 className="text-sm font-medium text-gray-900">Date Ranges</h4>
            
            {/* Start date range */}
            <fieldset>
              <legend className="block text-sm font-medium text-gray-700 mb-2">
                Start Date Range
              </legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DatePicker
                  label="From"
                  value={startDateFrom}
                  onChange={setStartDateFrom}
                  placeholder="Start date from"
                  id="start-date-from"
                />
                <DatePicker
                  label="To"
                  value={startDateTo}
                  onChange={setStartDateTo}
                  placeholder="Start date to"
                  min={startDateFrom}
                  id="start-date-to"
                />
              </div>
            </fieldset>
            
            {/* End date range */}
            <fieldset>
              <legend className="block text-sm font-medium text-gray-700 mb-2">
                End Date Range
              </legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DatePicker
                  label="From"
                  value={endDateFrom}
                  onChange={setEndDateFrom}
                  placeholder="End date from"
                  id="end-date-from"
                />
                <DatePicker
                  label="To"
                  value={endDateTo}
                  onChange={setEndDateTo}
                  placeholder="End date to"
                  min={endDateFrom}
                  id="end-date-to"
                />
              </div>
            </fieldset>
          </div>
          
          {/* Filter actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={clearFilters}
              className="btn-secondary text-sm w-full sm:w-auto min-h-[44px] touch-manipulation"
              disabled={!hasActiveFilters}
            >
              Clear All
            </button>
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="btn-primary text-sm w-full sm:w-auto min-h-[44px] touch-manipulation"
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Debounce utility function
function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null
  
  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout)
    }
    
    timeout = setTimeout(() => {
      func(...args)
    }, wait)
  }
}

export default SearchBar