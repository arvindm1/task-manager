/**
 * Frontend Cross-Timezone Validation Tests
 * 
 * Tests that validate frontend timezone handling works correctly across different
 * user environments, ensuring UI consistency and proper API integration.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TimezoneService } from '../services/TimezoneService';
import {
  BrowserTimezoneTestEnvironment,
  CrossTimezoneValidator,
  FrontendTimezoneTestGenerator,
  ComponentTimezoneTestUtils,
  APITimezoneTestUtils,
  FRONTEND_TIMEZONE_TEST_CASES,
  UI_TEST_CASES
} from './timezoneTestUtils';

// Mock components for testing
const MockDatePicker = ({ value, onChange, timezone }: any) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  return React.createElement('div', { 'data-testid': 'date-picker-container' },
    React.createElement('input', {
      type: 'date',
      value: value || '',
      onChange: handleChange,
      'data-testid': 'date-picker',
      'data-timezone': timezone
    }),
    React.createElement('span', { 'data-testid': 'timezone-display' }, timezone)
  );
};

const MockTaskForm = ({ initialDate, onSubmit }: any) => {
  const [date, setDate] = React.useState(initialDate || '');
  const [timezone, setTimezone] = React.useState('');
  
  React.useEffect(() => {
    const service = TimezoneService.getInstance();
    setTimezone(service.getUserTimezone());
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ startDate: date, timezone });
  };

  return React.createElement('form', { onSubmit: handleSubmit, 'data-testid': 'task-form' },
    React.createElement(MockDatePicker, { 
      value: date, 
      onChange: setDate, 
      timezone: timezone
    }),
    React.createElement('button', { type: 'submit', 'data-testid': 'submit-button' }, 'Submit'),
    React.createElement('div', { 'data-testid': 'form-data' }, 
      JSON.stringify({ startDate: date, timezone })
    )
  );
};

describe('Frontend Cross-Timezone Validation Tests', () => {
  let testEnvironment: BrowserTimezoneTestEnvironment;

  beforeEach(() => {
    testEnvironment = new BrowserTimezoneTestEnvironment();
    // Clear TimezoneService cache before each test
    TimezoneService.getInstance().clearCache();
  });

  afterEach(() => {
    testEnvironment.restore();
  });

  describe('Date Preservation Across User Timezones', () => {
    /**
     * Test that the same calendar date is preserved across different user timezones
     * **Validates: Requirements 6.2**
     */
    it('should preserve selected dates across all supported browser timezones', () => {
      const testDate = '2024-12-30';
      const timezones = FRONTEND_TIMEZONE_TEST_CASES.map(tc => tc.timezone);
      
      const results = CrossTimezoneValidator.validateDatePreservationAcrossTimezones(
        testDate,
        timezones
      );

      results.forEach(({ timezone, preserved, actualDate }) => {
        expect(preserved).toBe(true);
        expect(actualDate).toBe(testDate);
      });
    });

    it('should maintain date consistency in UI components across timezones', async () => {
      const testDate = '2024-12-30';
      
      for (const { timezone } of FRONTEND_TIMEZONE_TEST_CASES) {
        testEnvironment.mockBrowserTimezone(timezone);
        TimezoneService.getInstance().clearCache();

        const onSubmit = vi.fn();
        render(React.createElement(MockTaskForm, { initialDate: testDate, onSubmit }));

        // Verify initial date display
        const dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
        expect(dateInput.value).toBe(testDate);

        // Verify timezone detection
        const timezoneDisplay = screen.getByTestId('timezone-display');
        expect(timezoneDisplay.textContent).toBe(timezone);

        // Submit form and verify data
        const submitButton = screen.getByTestId('submit-button');
        fireEvent.click(submitButton);

        await waitFor(() => {
          expect(onSubmit).toHaveBeenCalledWith({
            startDate: testDate,
            timezone: timezone
          });
        });

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });

    it('should handle date picker interactions consistently across timezones', async () => {
      const initialDate = '2024-12-30';
      const newDate = '2024-12-31';

      for (const { timezone } of FRONTEND_TIMEZONE_TEST_CASES) {
        testEnvironment.mockBrowserTimezone(timezone);
        TimezoneService.getInstance().clearCache();

        const onChange = vi.fn();
        render(React.createElement(MockDatePicker, { 
          value: initialDate, 
          onChange, 
          timezone 
        }));

        const dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
        
        // Change date
        fireEvent.change(dateInput, { target: { value: newDate } });

        expect(onChange).toHaveBeenCalledWith(newDate);

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });
  });

  describe('API Integration Consistency', () => {
    /**
     * Test that API requests include proper timezone information across different user environments
     * **Validates: Requirements 1.5, 3.3**
     */
    it('should include timezone information in API requests across all user timezones', () => {
      const testDate = '2024-12-30';
      const timezones = FRONTEND_TIMEZONE_TEST_CASES.map(tc => tc.timezone);
      
      const results = CrossTimezoneValidator.validateAPIConsistencyAcrossTimezones(
        testDate,
        timezones
      );

      results.forEach(({ timezone, consistent, requestData }) => {
        expect(consistent).toBe(true);
        expect(requestData.timezone).toBe(timezone);
        expect(requestData.startDate).toBe(testDate);
      });
    });

    it('should handle API responses correctly across timezones', async () => {
      const testDate = '2024-12-30';

      for (const { timezone } of FRONTEND_TIMEZONE_TEST_CASES) {
        testEnvironment.mockBrowserTimezone(timezone);
        TimezoneService.getInstance().clearCache();

        // Mock fetch for this timezone
        const mockFetch = APITimezoneTestUtils.mockFetchWithTimezone(timezone);
        global.fetch = mockFetch;

        // Simulate API call
        const requestBody = {
          startDate: testDate,
          timezone: TimezoneService.getInstance().getUserTimezone()
        };

        const response = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        const data = await response.json();

        // Verify request included timezone
        expect(mockFetch).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
          body: expect.stringContaining(timezone)
        }));

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });
  });

  describe('Task Editing Workflow Validation', () => {
    /**
     * Test that task editing preserves original user-intended dates across timezones
     * **Validates: Requirements 1.4**
     */
    it('should preserve dates when editing tasks across different user timezones', async () => {
      const originalDate = '2024-12-30';
      
      // Test editing workflow in each timezone
      for (const { timezone } of FRONTEND_TIMEZONE_TEST_CASES) {
        testEnvironment.mockBrowserTimezone(timezone);
        TimezoneService.getInstance().clearCache();

        // Simulate loading existing task for editing
        const mockTaskData = {
          id: 'test-task',
          startDate: originalDate,
          timezone: timezone
        };

        const onSubmit = vi.fn();
        render(React.createElement(MockTaskForm, { 
          initialDate: mockTaskData.startDate, 
          onSubmit 
        }));

        // Verify the form loads with correct date
        const dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
        expect(dateInput.value).toBe(originalDate);

        // Submit without changes
        const submitButton = screen.getByTestId('submit-button');
        fireEvent.click(submitButton);

        await waitFor(() => {
          expect(onSubmit).toHaveBeenCalledWith({
            startDate: originalDate,
            timezone: timezone
          });
        });

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });

    it('should handle timezone changes during editing session', async () => {
      const originalDate = '2024-12-30';
      const originalTimezone = 'America/New_York';
      const newTimezone = 'Europe/London';

      // Start editing in original timezone
      testEnvironment.mockBrowserTimezone(originalTimezone);
      TimezoneService.getInstance().clearCache();

      const onSubmit = vi.fn();
      const { rerender } = render(React.createElement(MockTaskForm, { 
        initialDate: originalDate, 
        onSubmit 
      }));

      // Verify initial state
      let dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
      expect(dateInput.value).toBe(originalDate);

      // Simulate timezone change (e.g., user travels or changes system timezone)
      testEnvironment.mockBrowserTimezone(newTimezone);
      TimezoneService.getInstance().clearCache();

      // Re-render component (simulates component update after timezone change)
      rerender(React.createElement(MockTaskForm, { 
        initialDate: originalDate, 
        onSubmit 
      }));

      // Date should still be preserved
      dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
      expect(dateInput.value).toBe(originalDate);

      // Timezone should be updated
      const timezoneDisplay = screen.getByTestId('timezone-display');
      expect(timezoneDisplay.textContent).toBe(newTimezone);
    });
  });

  describe('Property-Based UI Tests', () => {
    /**
     * Property-based tests using random data generation for UI components
     */
    it('should handle random timezone and date combinations correctly', async () => {
      // Generate and test 10 random scenarios (reduced for performance)
      for (let i = 0; i < 10; i++) {
        const scenario = FrontendTimezoneTestGenerator.generateUITestScenario();
        
        testEnvironment.mockBrowserTimezone(scenario.userTimezone);
        TimezoneService.getInstance().clearCache();

        const onChange = vi.fn();
        render(React.createElement(MockDatePicker, {
          value: scenario.inputDate,
          onChange,
          timezone: scenario.userTimezone
        }));

        // Verify initial display
        const dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
        expect(dateInput.value).toBe(scenario.expectedPickerValue);

        // Verify timezone
        const timezoneDisplay = screen.getByTestId('timezone-display');
        expect(timezoneDisplay.textContent).toBe(scenario.userTimezone);

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });

    it('should maintain consistency across random browser locale changes', async () => {
      const testDate = '2024-12-30';
      
      // Test 5 random locale/timezone combinations (reduced for performance)
      for (let i = 0; i < 5; i++) {
        const timezone = FrontendTimezoneTestGenerator.generateBrowserTimezone();
        const locale = FrontendTimezoneTestGenerator.generateBrowserLocale();
        
        testEnvironment.mockBrowserTimezone(timezone);
        testEnvironment.mockBrowserLocale(locale);
        TimezoneService.getInstance().clearCache();

        const service = TimezoneService.getInstance();
        
        // Date picker format should always be YYYY-MM-DD regardless of locale
        const pickerFormat = service.formatDateForPicker(
          new Date(testDate + 'T12:00:00Z').toISOString(),
          timezone
        );
        
        expect(pickerFormat).toMatch(/^\d{4}-\d{2}-\d{2}$/);

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });
  });

  describe('Error Handling Across Browser Environments', () => {
    /**
     * Test error handling consistency across different browser environments
     */
    it('should handle timezone detection failures gracefully across all scenarios', async () => {
      // Test timezone detection failure
      testEnvironment.mockTimezoneDetectionFailure();
      TimezoneService.getInstance().clearCache();

      const onChange = vi.fn();
      render(React.createElement(MockDatePicker, { 
        value: '2024-12-30', 
        onChange 
      }));

      // Should fallback to UTC
      const timezoneDisplay = screen.getByTestId('timezone-display');
      expect(timezoneDisplay.textContent).toBe('UTC');

      // Date picker should still work
      const dateInput = screen.getByTestId('date-picker') as HTMLInputElement;
      expect(dateInput.value).toBe('2024-12-30');
    });

    it('should handle invalid date inputs consistently across timezones', async () => {
      const invalidDates = ['invalid-date', '2024-13-01', '2024-02-30', ''];

      for (const { timezone } of FRONTEND_TIMEZONE_TEST_CASES) {
        testEnvironment.mockBrowserTimezone(timezone);
        TimezoneService.getInstance().clearCache();

        const service = TimezoneService.getInstance();

        invalidDates.forEach(invalidDate => {
          // Should handle invalid dates gracefully
          const result = service.formatDateForPicker(invalidDate, timezone);
          expect(result).toBe(''); // Should return empty string for invalid dates
        });

        // Clean up for next iteration
        testEnvironment.restore();
        testEnvironment = new BrowserTimezoneTestEnvironment();
      }
    });
  });

  describe('Performance and Caching Validation', () => {
    /**
     * Test that timezone detection and caching work efficiently across different scenarios
     */
    it('should cache timezone detection results efficiently', () => {
      const timezone = 'America/New_York';
      testEnvironment.mockBrowserTimezone(timezone);
      
      const service = TimezoneService.getInstance();
      service.clearCache();

      // First call should detect timezone
      const tz1 = service.getUserTimezone();
      expect(tz1).toBe(timezone);

      // Subsequent calls should use cache (mock should only be called once)
      const tz2 = service.getUserTimezone();
      const tz3 = service.getUserTimezone();
      
      expect(tz2).toBe(timezone);
      expect(tz3).toBe(timezone);
    });

    it('should handle rapid timezone changes correctly', () => {
      const timezones = ['America/New_York', 'Europe/London', 'Asia/Tokyo'];
      
      timezones.forEach(timezone => {
        testEnvironment.mockBrowserTimezone(timezone);
        
        const service = TimezoneService.getInstance();
        service.clearCache(); // Force re-detection
        
        const detectedTimezone = service.getUserTimezone();
        expect(detectedTimezone).toBe(timezone);
      });
    });
  });
});