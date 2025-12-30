import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import DatePicker from './DatePicker';

describe('DatePicker Property-Based Tests', () => {
  beforeEach(() => {
    cleanup();
  });

  /**
   * Property 1: Date Selection Consistency
   * For any date selected in a date picker, the displayed date should match the selected date exactly, 
   * regardless of internal timezone conversions.
   * Validates: Requirements 1.1
   * Feature: date-picker-fix, Property 1: Date Selection Consistency
   */
  it('Property 1: Date Selection Consistency - selected date matches displayed date exactly', () => {
    // Generate valid dates in YYYY-MM-DD format
    const dateArbitrary = fc.record({
      year: fc.integer({ min: 2020, max: 2030 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 }) // Use 28 to avoid leap year and month boundary issues
    }).map(({ year, month, day }) => {
      const monthStr = month.toString().padStart(2, '0');
      const dayStr = day.toString().padStart(2, '0');
      return `${year}-${monthStr}-${dayStr}`;
    });

    fc.assert(
      fc.property(
        dateArbitrary,
        (testDate) => {
          cleanup(); // Clean up before each property test iteration
          
          const onChange = vi.fn();
          const testId = `date-picker-${Math.random().toString(36).substr(2, 9)}`;
          
          // Render DatePicker with the test date as initial value
          const { rerender, unmount } = render(
            <DatePicker 
              value={testDate} 
              onChange={onChange} 
              label="Test Date"
              id={testId}
            />
          );

          // Get the input element by its unique ID
          const input = document.getElementById(testId) as HTMLInputElement;
          expect(input).toBeTruthy();
          
          // Verify that the displayed value matches the provided date exactly
          expect(input.value).toBe(testDate);

          // Simulate user selecting the same date (should remain consistent)
          fireEvent.change(input, { target: { value: testDate } });
          
          // Verify onChange was called with the exact same date
          expect(onChange).toHaveBeenCalledWith(testDate);

          // Test that re-rendering with the same date maintains consistency
          rerender(
            <DatePicker 
              value={testDate} 
              onChange={onChange} 
              label="Test Date"
              id={testId}
            />
          );

          // Verify the value is still exactly the same
          expect(input.value).toBe(testDate);

          // Test with different date formats that should be normalized
          const isoDate = `${testDate}T00:00:00.000Z`;
          rerender(
            <DatePicker 
              value={isoDate} 
              onChange={onChange} 
              label="Test Date"
              id={testId}
            />
          );

          // Should extract and display just the date part
          expect(input.value).toBe(testDate);

          // Test that selecting a new date works correctly
          const newDate = '2025-01-15';
          fireEvent.change(input, { target: { value: newDate } });
          
          // Should call onChange with the new date
          expect(onChange).toHaveBeenCalledWith(newDate);

          // Clean up after this iteration
          unmount();
          
          return true;
        }
      ),
      { numRuns: 100 } // Run 100 iterations as specified in design
    );
  });

  /**
   * Property 1 Extended: Date format consistency across different input formats
   * Tests that the DatePicker consistently handles various date input formats
   */
  it('Property 1 Extended: Date format consistency across input formats', () => {
    // Generate dates in different formats that should all normalize to YYYY-MM-DD
    const dateFormatArbitrary = fc.record({
      year: fc.integer({ min: 2020, max: 2030 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 })
    }).chain(({ year, month, day }) => {
      const monthStr = month.toString().padStart(2, '0');
      const dayStr = day.toString().padStart(2, '0');
      const expectedDate = `${year}-${monthStr}-${dayStr}`;
      
      return fc.constantFrom(
        // Standard YYYY-MM-DD format
        { input: expectedDate, expected: expectedDate },
        // ISO string format
        { input: `${expectedDate}T00:00:00.000Z`, expected: expectedDate },
        // ISO string with timezone
        { input: `${expectedDate}T12:00:00.000-05:00`, expected: expectedDate },
        // ISO string with different time
        { input: `${expectedDate}T23:59:59.999Z`, expected: expectedDate }
      );
    });

    fc.assert(
      fc.property(
        dateFormatArbitrary,
        ({ input, expected }) => {
          cleanup(); // Clean up before each property test iteration
          
          const onChange = vi.fn();
          const testId = `date-picker-${Math.random().toString(36).substr(2, 9)}`;
          
          // Render DatePicker with the input format
          const { unmount } = render(
            <DatePicker 
              value={input} 
              onChange={onChange} 
              label="Test Date Format"
              id={testId}
            />
          );

          // Get the input element by its unique ID
          const input_element = document.getElementById(testId) as HTMLInputElement;
          expect(input_element).toBeTruthy();
          
          // Verify that regardless of input format, the displayed value is in YYYY-MM-DD format
          expect(input_element.value).toBe(expected);

          // Test that the formatDateForInput function handles the conversion correctly
          // by simulating a change event and verifying the output format
          fireEvent.change(input_element, { target: { value: expected } });
          
          // Should always call onChange with YYYY-MM-DD format
          expect(onChange).toHaveBeenCalledWith(expected);

          // Clean up after this iteration
          unmount();

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 1 Edge Cases: Invalid date handling consistency
   * Tests that the DatePicker consistently handles invalid dates
   */
  it('Property 1 Edge Cases: Invalid date handling maintains consistency', () => {
    // Generate various invalid date inputs
    const invalidDateArbitrary = fc.constantFrom(
      '',           // Empty string
      'invalid',    // Invalid string
      '2024-13-01', // Invalid month
      '2024-01-32', // Invalid day
      '2024-02-30', // Invalid day for February
      'not-a-date', // Completely invalid
      '2024/12/30', // Wrong format
      '12-30-2024'  // Wrong format
    );

    fc.assert(
      fc.property(
        invalidDateArbitrary,
        (invalidInput) => {
          cleanup(); // Clean up before each property test iteration
          
          const onChange = vi.fn();
          const testId = `date-picker-${Math.random().toString(36).substr(2, 9)}`;
          
          // Render DatePicker with invalid input
          const { unmount } = render(
            <DatePicker 
              value={invalidInput} 
              onChange={onChange} 
              label="Test Date Invalid"
              id={testId}
            />
          );

          // Get the input element by its unique ID
          const input = document.getElementById(testId) as HTMLInputElement;
          expect(input).toBeTruthy();
          
          // For invalid dates, the DatePicker should either:
          // 1. Display empty string (for completely invalid inputs)
          // 2. Display a valid date if it can extract one
          // The key is that it should be consistent and not crash
          
          const displayedValue = input.value;
          
          // If a value is displayed, it should be in valid YYYY-MM-DD format or empty
          if (displayedValue !== '') {
            expect(displayedValue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          }

          // Test that user can still interact with the picker after invalid input
          const validDate = '2024-12-30';
          fireEvent.change(input, { target: { value: validDate } });
          
          // Should handle the valid date correctly
          expect(onChange).toHaveBeenCalledWith(validDate);

          // Clean up after this iteration
          unmount();

          return true;
        }
      ),
      { numRuns: 50 } // Fewer runs for edge cases
    );
  });

  /**
   * Property 1 Boundary Cases: Date boundary handling consistency
   * Tests that the DatePicker consistently handles date boundaries (year changes, leap years, etc.)
   */
  it('Property 1 Boundary Cases: Date boundaries maintain selection consistency', () => {
    // Generate boundary dates that are known to cause issues
    const boundaryDateArbitrary = fc.constantFrom(
      '2024-01-01', // New Year's Day
      '2024-12-31', // New Year's Eve
      '2024-02-29', // Leap year day
      '2023-02-28', // Non-leap year February end
      '2024-03-01', // Day after leap year February
      '2020-02-29', // Another leap year
      '2100-02-28', // Non-leap century year
      '2000-02-29', // Leap century year
      '2024-06-30', // Mid-year boundary
      '2024-07-01'  // Mid-year boundary
    );

    fc.assert(
      fc.property(
        boundaryDateArbitrary,
        (boundaryDate) => {
          cleanup(); // Clean up before each property test iteration
          
          const onChange = vi.fn();
          const testId = `date-picker-${Math.random().toString(36).substr(2, 9)}`;
          
          // Render DatePicker with boundary date
          const { unmount } = render(
            <DatePicker 
              value={boundaryDate} 
              onChange={onChange} 
              label="Test Date Boundary"
              id={testId}
            />
          );

          // Get the input element by its unique ID
          const input = document.getElementById(testId) as HTMLInputElement;
          expect(input).toBeTruthy();
          
          // Verify that boundary dates are displayed exactly as provided
          expect(input.value).toBe(boundaryDate);

          // Test that selecting the boundary date works correctly
          fireEvent.change(input, { target: { value: boundaryDate } });
          
          // Should call onChange with the exact boundary date
          expect(onChange).toHaveBeenCalledWith(boundaryDate);

          // Clean up after this iteration
          unmount();

          return true;
        }
      ),
      { numRuns: 50 } // Test all boundary cases
    );
  });
});