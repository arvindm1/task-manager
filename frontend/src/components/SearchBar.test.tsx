import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchBar from './SearchBar'
import type { SearchTasksRequest } from '../types/task'

describe('SearchBar', () => {
  it('renders search input with placeholder', () => {
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    expect(screen.getByPlaceholderText('Search tasks by description...')).toBeInTheDocument()
  })

  it('calls onSearch with query when text is entered', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    const searchInput = screen.getByPlaceholderText('Search tasks by description...')
    await user.type(searchInput, 'test query')
    
    // Wait for debounced search
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith({ query: 'test query' })
    }, { timeout: 500 })
  })

  it('shows filter panel when filter button is clicked', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    const filterButton = screen.getByLabelText('Show filters')
    await user.click(filterButton)
    
    expect(screen.getByText('Advanced Filters')).toBeInTheDocument()
  })

  it('filters by status when status is selected', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    // Open filters
    const filterButton = screen.getByLabelText('Show filters')
    await user.click(filterButton)
    
    // Select status
    const statusSelect = screen.getByLabelText('Status')
    await user.selectOptions(statusSelect, 'In Progress')
    
    // Wait for debounced search
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith({ status: 'In Progress' })
    }, { timeout: 500 })
  })

  it('shows active filters when filters are applied', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    // Enter search query
    const searchInput = screen.getByPlaceholderText('Search tasks by description...')
    await user.type(searchInput, 'test')
    
    // Wait for active filters to appear
    await waitFor(() => {
      expect(screen.getByText('Active filters:')).toBeInTheDocument()
      expect(screen.getByText('Text: "test"')).toBeInTheDocument()
    })
  })

  it('clears all filters when clear button is clicked', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    // Enter search query
    const searchInput = screen.getByPlaceholderText('Search tasks by description...')
    await user.type(searchInput, 'test')
    
    // Wait for filters to appear
    await waitFor(() => {
      expect(screen.getByLabelText('Clear all filters')).toBeInTheDocument()
    })
    
    // Clear filters
    const clearButton = screen.getByLabelText('Clear all filters')
    await user.click(clearButton)
    
    // Verify input is cleared
    expect(searchInput).toHaveValue('')
    
    // Wait for search to be called with empty params
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith({})
    }, { timeout: 500 })
  })

  it('initializes with provided initial parameters', () => {
    const mockOnSearch = vi.fn()
    const initialParams: SearchTasksRequest = {
      query: 'initial query',
      status: 'Completed'
    }
    
    render(<SearchBar onSearch={mockOnSearch} initialParams={initialParams} />)
    
    const searchInput = screen.getByPlaceholderText('Search tasks by description...')
    expect(searchInput).toHaveValue('initial query')
    expect(screen.getByText('Active filters:')).toBeInTheDocument()
    expect(screen.getByText('Text: "initial query"')).toBeInTheDocument()
  })

  it('debounces search calls', async () => {
    const user = userEvent.setup()
    const mockOnSearch = vi.fn()
    render(<SearchBar onSearch={mockOnSearch} />)
    
    const searchInput = screen.getByPlaceholderText('Search tasks by description...')
    
    // Type multiple characters quickly
    await user.type(searchInput, 'abc')
    
    // Should not call onSearch immediately
    expect(mockOnSearch).not.toHaveBeenCalled()
    
    // Wait for debounced call
    await waitFor(() => {
      expect(mockOnSearch).toHaveBeenCalledWith({ query: 'abc' })
    }, { timeout: 500 })
    
    // Should only be called once due to debouncing
    expect(mockOnSearch).toHaveBeenCalledTimes(1)
  })
})