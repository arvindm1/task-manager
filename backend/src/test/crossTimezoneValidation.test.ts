/**
 * Cross-Timezone Validation Tests
 * 
 * Tests that validate timezone handling works correctly across different
 * user timezones, ensuring date preservation and consistency.
 */

import { TimezoneConverter } from '../services/TimezoneConverter';
import { 
  TimezoneTestEnvironment,
  TimezoneTestDataGenerator,
  TimezoneTestAssertions,
  TEST_TIMEZONES,
  DATE_CONVERSION_TEST_CASES,
  DST_TRANSITION_TEST_CASES
} from './timezoneTestUtils';

describe('Cross-Timezone Validation Tests', () => {
  let converter: TimezoneConverter;
  let testEnvironment: TimezoneTestEnvironment;

  beforeEach(() => {
    converter = new TimezoneConverter();
    testEnvironment = new TimezoneTestEnvironment();
  });

  afterEach(() => {
    testEnvironment.restore();
  });

  describe('Date Preservation Across Timezones', () => {
    /**
     * Test that the same calendar date is preserved across different user timezones
     * **Validates: Requirements 6.2**
     */
    it('should preserve the same calendar date across all supported timezones', () => {
      const testDate = '2024-12-30';
      
      TEST_TIMEZONES.forEach(({ timezone }) => {
        // Convert local date to UTC and back
        const utcDate = converter.localDateToUTC(testDate, timezone);
        const backToLocal = converter.utcToLocalDate(utcDate, timezone);
        
        expect(backToLocal).toBe(testDate);
      });
    });

    it('should preserve dates during DST transitions', () => {
      DST_TRANSITION_TEST_CASES.forEach(testCase => {
        // Test date before DST transition
        TimezoneTestAssertions.assertDatePreservation(
          testCase.beforeDST.localDate,
          testCase.timezone,
          converter
        );

        // Test date after DST transition
        TimezoneTestAssertions.assertDatePreservation(
          testCase.afterDST.localDate,
          testCase.timezone,
          converter
        );
      });
    });

    it('should handle edge case dates consistently across timezones', () => {
      const edgeCaseDates = [
        '2024-01-01', // New Year
        '2024-02-29', // Leap year
        '2024-12-31', // Year end
        '2024-03-31', // Month with 31 days
        '2024-04-30', // Month with 30 days
      ];

      edgeCaseDates.forEach(date => {
        TEST_TIMEZONES.forEach(({ timezone }) => {
          TimezoneTestAssertions.assertDatePreservation(
            date,
            timezone,
            converter
          );
        });
      });
    });
  });

  describe('Date Range Search Validation', () => {
    /**
     * Test that date range searches work correctly across timezone boundaries
     * **Validates: Requirements 4.4, 4.5**
     */
    it('should handle date range queries correctly across timezone boundaries', () => {
      const startDate = '2024-12-30';
      const endDate = '2024-12-31';

      TEST_TIMEZONES.forEach(({ timezone }) => {
        const range = converter.dateRangeToUTC(startDate, endDate, timezone);
        
        // Verify range boundaries
        TimezoneTestAssertions.assertDateRangeBoundaries(
          startDate,
          endDate,
          timezone,
          converter
        );

        // Verify the range makes sense
        expect(range.startUTC.getTime()).toBeLessThan(range.endUTC.getTime());
      });
    });

    it('should handle single-day ranges correctly', () => {
      const singleDate = '2024-12-30';

      TEST_TIMEZONES.forEach(({ timezone }) => {
        const range = converter.dateRangeToUTC(singleDate, singleDate, timezone);
        
        // For single day, start should be beginning of day, end should be end of day
        expect(range.endUTC.getTime()).toBeGreaterThan(range.startUTC.getTime());
        
        // Should span exactly one day (in UTC terms)
        const timeDiff = range.endUTC.getTime() - range.startUTC.getTime();
        const oneDayInMs = 24 * 60 * 60 * 1000;
        expect(timeDiff).toBeLessThanOrEqual(oneDayInMs);
      });
    });

    it('should handle cross-year date ranges', () => {
      const startDate = '2024-12-30';
      const endDate = '2025-01-02';

      TEST_TIMEZONES.forEach(({ timezone }) => {
        TimezoneTestAssertions.assertDateRangeBoundaries(
          startDate,
          endDate,
          timezone,
          converter
        );
      });
    });
  });

  describe('Task Editing Date Preservation', () => {
    /**
     * Test that task editing preserves original user-intended dates
     * **Validates: Requirements 1.4**
     */
    it('should preserve original dates when editing tasks across timezones', () => {
      const originalDate = '2024-12-30';
      
      TEST_TIMEZONES.forEach(({ timezone }) => {
        // Simulate original task creation
        const originalUTC = converter.localDateToUTC(originalDate, timezone);
        
        // Simulate loading task for editing (convert back to local)
        const editingDate = converter.utcToLocalDate(originalUTC, timezone);
        
        // Should match original
        expect(editingDate).toBe(originalDate);
        
        // Simulate saving after editing (should preserve date)
        const savedUTC = converter.localDateToUTC(editingDate, timezone);
        const finalDate = converter.utcToLocalDate(savedUTC, timezone);
        
        expect(finalDate).toBe(originalDate);
      });
    });

    it('should handle timezone changes during editing session', () => {
      const originalDate = '2024-12-30';
      const originalTimezone = 'America/New_York';
      const newTimezone = 'Europe/London';
      
      // Create task in original timezone
      const utcDate = converter.localDateToUTC(originalDate, originalTimezone);
      
      // Edit in different timezone - should show equivalent local date
      const editDate = converter.utcToLocalDate(utcDate, newTimezone);
      
      // When converting between timezones, the calendar date might change
      // This is expected behavior - the UTC timestamp represents the same moment,
      // but the local date representation changes based on timezone
      
      // Verify round-trip consistency within each timezone
      const backToUTC = converter.localDateToUTC(editDate, newTimezone);
      const finalEditDate = converter.utcToLocalDate(backToUTC, newTimezone);
      
      // Round-trip within the new timezone should be consistent
      expect(finalEditDate).toBe(editDate);
      
      // Also verify that the edit date is a valid date format
      expect(editDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      
      // The original date should round-trip correctly in its own timezone
      const originalBackToLocal = converter.utcToLocalDate(utcDate, originalTimezone);
      expect(originalBackToLocal).toBe(originalDate);
    });
  });

  describe('Property-Based Cross-Timezone Tests', () => {
    /**
     * Property-based tests using random data generation
     */
    it('should preserve dates for any random date and timezone combination', () => {
      // Generate 50 random test cases
      for (let i = 0; i < 50; i++) {
        const randomDate = TimezoneTestDataGenerator.generateRandomDate();
        const randomTimezone = TimezoneTestDataGenerator.generateRandomTimezone();
        
        TimezoneTestAssertions.assertDatePreservation(
          randomDate,
          randomTimezone,
          converter
        );
      }
    });

    it('should handle random date ranges correctly', () => {
      // Generate 30 random date range test cases
      for (let i = 0; i < 30; i++) {
        const { startDate, endDate } = TimezoneTestDataGenerator.generateDateRange();
        const randomTimezone = TimezoneTestDataGenerator.generateRandomTimezone();
        
        TimezoneTestAssertions.assertDateRangeBoundaries(
          startDate,
          endDate,
          randomTimezone,
          converter
        );
      }
    });

    it('should handle DST transitions for all timezones with DST', () => {
      TEST_TIMEZONES
        .filter(tz => tz.dstTransition)
        .forEach(({ timezone }) => {
          const dstDates = TimezoneTestDataGenerator.generateDSTTransitionDates(timezone);
          
          dstDates.forEach(transitionDate => {
            // Test day before transition
            const beforeDate = new Date(transitionDate);
            beforeDate.setDate(beforeDate.getDate() - 1);
            const beforeDateStr = beforeDate.toISOString().split('T')[0];
            
            // Test day after transition
            const afterDate = new Date(transitionDate);
            afterDate.setDate(afterDate.getDate() + 1);
            const afterDateStr = afterDate.toISOString().split('T')[0];
            
            TimezoneTestAssertions.assertDatePreservation(
              beforeDateStr,
              timezone,
              converter
            );
            
            TimezoneTestAssertions.assertDatePreservation(
              afterDateStr,
              timezone,
              converter
            );
          });
        });
    });
  });

  describe('UTC Storage Consistency', () => {
    /**
     * Test that UTC storage is consistent across different input timezones
     * **Validates: Requirements 2.1, 2.2**
     */
    it('should store equivalent UTC times for same local date across timezones', () => {
      const testDate = '2024-12-30';
      const utcResults: { timezone: string; utcTime: number }[] = [];
      
      TEST_TIMEZONES.forEach(({ timezone }) => {
        const utcDate = converter.localDateToUTC(testDate, timezone);
        utcResults.push({
          timezone,
          utcTime: utcDate.getTime()
        });
      });
      
      // All should represent the same calendar date (2024-12-30) in their respective timezones
      // The UTC times will be different, but each should correctly represent the local date
      utcResults.forEach(({ timezone, utcTime }) => {
        const backToLocal = converter.utcToLocalDate(new Date(utcTime), timezone);
        expect(backToLocal).toBe(testDate);
      });
    });

    it('should maintain UTC storage integrity during round-trip conversions', () => {
      const testCases = [
        { date: '2024-01-15', timezone: 'America/New_York' },
        { date: '2024-07-15', timezone: 'America/New_York' }, // DST
        { date: '2024-12-30', timezone: 'Europe/London' },
        { date: '2024-06-15', timezone: 'Europe/London' }, // BST
        { date: '2024-12-30', timezone: 'Asia/Tokyo' },
        { date: '2024-12-30', timezone: 'UTC' },
      ];

      testCases.forEach(({ date, timezone }) => {
        const utc1 = converter.localDateToUTC(date, timezone);
        const local = converter.utcToLocalDate(utc1, timezone);
        const utc2 = converter.localDateToUTC(local, timezone);
        
        // UTC times should be identical after round-trip
        expect(utc1.getTime()).toBe(utc2.getTime());
        expect(local).toBe(date);
      });
    });
  });

  describe('Error Handling Across Timezones', () => {
    /**
     * Test error handling consistency across different timezones
     */
    it('should handle invalid dates consistently across all timezones', () => {
      const invalidDates = [
        'invalid-date',
        '2024-13-01', // Invalid month
        '2024-02-30', // Invalid day for February
        '2024-04-31', // Invalid day for April
        ''
      ];

      TEST_TIMEZONES.forEach(({ timezone }) => {
        invalidDates.forEach(invalidDate => {
          expect(() => {
            converter.localDateToUTC(invalidDate, timezone);
          }).toThrow();
        });
      });
    });

    it('should handle invalid timezones consistently', () => {
      const validDate = '2024-12-30';
      const invalidTimezones = [
        'Invalid/Timezone',
        'America/NonExistent',
        'Europe/Fake',
        ''
      ];

      invalidTimezones.forEach(invalidTimezone => {
        expect(() => {
          converter.localDateToUTC(validDate, invalidTimezone);
        }).toThrow();
      });
    });
  });
});