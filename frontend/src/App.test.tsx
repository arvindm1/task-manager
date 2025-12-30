import { render, screen, waitFor } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { NotificationProvider } from './hooks/useNotification'
import App from './App'
import * as api from './lib/api'

// Mock the API module
vi.mock('./lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  }
}))

const createTestQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
})

const renderWithProviders = (component: React.ReactElement) => {
  const queryClient = createTestQueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <NotificationProvider>
          {component}
        </NotificationProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders task tracking header', () => {
    // Mock empty tasks response with pagination
    vi.mocked(api.api.get).mockResolvedValue({ 
      data: {
        data: [],
        pagination: {
          page: 1,
          limit: 10,
          totalCount: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false
        }
      }
    })
    
    renderWithProviders(<App />)
    expect(screen.getByText('Task Tracking')).toBeInTheDocument()
  })

  it('renders task list component', async () => {
    // Mock empty tasks response with pagination
    vi.mocked(api.api.get).mockResolvedValue({ 
      data: {
        data: [],
        pagination: {
          page: 1,
          limit: 10,
          totalCount: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false
        }
      }
    })
    
    renderWithProviders(<App />)
    
    // Wait for the component to load and show the main Tasks heading (not navigation)
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Tasks' })).toBeInTheDocument()
    })
    
    // Should show empty state message
    expect(screen.getByText('No tasks yet')).toBeInTheDocument()
  })
})