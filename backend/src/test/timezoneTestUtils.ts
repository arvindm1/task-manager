/**
 * Timezone Test Utilities
 * 
 * Provides comprehensive utilities for testing timezone-related functionality
 * across different scenarios including DST transitions and edge cases.
 */

import { TimezoneConverter } from '../services/TimezoneConverter';

export interface TimezoneTestCase {
  timezone: string;
  displayName: string;
  utcOffset: string;
  dstTransition?: {
    spring: string; // Date when DST starts (YYYY-MM-DD)
    fall: string;   // Date when DST ends (YYYY-MM-DD)
  };
}

export interface DateTestCase {
  localDate: string;
  timezone: string;
  expectedUTCHour: number;
  description: string;
}

export interface DSTTestCase {
  timezone: string;
  transitionDate: string;
  beforeDST: {
    localDate: string;
    expectedUTCOffset: number;
  };
  afterDST: {
    localDate: string;
    expectedUTCOffset: number;
  };
}

/**
 * Common timezones for testing with their characteristics
 */
export const TEST_TIMEZONES: TimezoneTestCase[] = [
  {
    timezone: 'UTC',
    displayName: 'Coordinated Universal Time',
    utcOffset: '+00:00'
  },
  {
    timezone: 'America/New_York',
    displayName: 'Eastern Time',
    utcOffset: '-05:00/-04:00',
    dstTransition: {
      spring: '2024-03-10', // Second Sunday in March
      fall: '2024-11-03'    // First Sunday in November
    }
  },
  {
    timezone: 'America/Los_Angeles',
    displayName: 'Pacific Time',
    utcOffset: '-08:00/-07:00',
    dstTransition: {
      spring: '2024-03-10',
      fall: '2024-11-03'
    }
  },
  {
    timezone: 'Europe/London',
    displayName: 'Greenwich Mean Time / British Summer Time',
    utcOffset: '+00:00/+01:00',
    dstTransition: {
      spring: '2024-03-31', // Last Sunday in March
      fall: '2024-10-27'    // Last Sunday in October
    }
  },
  {
    timezone: 'Europe/Berlin',
    displayName: 'Central European Time',
    utcOffset: '+01:00/+02:00',
    dstTransition: {
      spring: '2024-03-31',
      fall: '2024-10-27'
    }
  },
  {
    timezone: 'Asia/Tokyo',
    displayName: 'Japan Standard Time',
    utcOffset: '+09:00'
    // No DST in Japan
  },
  {
    timezone: 'Australia/Sydney',
    displayName: 'Australian Eastern Time',
    utcOffset: '+10:00/+11:00',
    dstTransition: {
      spring: '2024-10-06', // First Sunday in October
      fall: '2024-04-07'    // First Sunday in April
    }
  }
];

/**
 * Test cases for date conversion across different timezones
 */
export const DATE_CONVERSION_TEST_CASES: DateTestCase[] = [
  {
    localDate: '2024-12-30',
    timezone: 'UTC',
    expectedUTCHour: 0,
    description: 'UTC timezone should not shift dates'
  },
  {
    localDate: '2024-12-30',
    timezone: 'America/New_York',
    expectedUTCHour: 5, // EST is UTC-5
    description: 'Eastern Time winter (EST) conversion'
  },
  {
    localDate: '2024-07-15',
    timezone: 'America/New_York',
    expectedUTCHour: 4, // EDT is UTC-4
    description: 'Eastern Time summer (EDT) conversion'
  },
  {
    localDate: '2024-12-30',
    timezone: 'Asia/Tokyo',
    expectedUTCHour: 15, // JST is UTC+9, so previous day in UTC
    description: 'Tokyo timezone conversion (crosses date boundary)'
  },
  {
    localDate: '2024-01-01',
    timezone: 'Australia/Sydney',
    expectedUTCHour: 13, // AEDT is UTC+11 in summer
    description: 'Sydney summer time conversion'
  }
];

/**
 * DST transition test cases
 */
export const DST_TRANSITION_TEST_CASES: DSTTestCase[] = [
  {
    timezone: 'America/New_York',
    transitionDate: '2024-03-10',
    beforeDST: {
      localDate: '2024-03-09',
      expectedUTCOffset: -5 // EST
    },
    afterDST: {
      localDate: '2024-03-11',
      expectedUTCOffset: -4 // EDT
    }
  },
  {
    timezone: 'Europe/London',
    transitionDate: '2024-03-31',
    beforeDST: {
      localDate: '2024-03-30',
      expectedUTCOffset: 0 // GMT
    },
    afterDST: {
      localDate: '2024-04-01',
      expectedUTCOffset: 1 // BST
    }
  }
];

/**
 * Edge case dates for testing
 */
export const EDGE_CASE_DATES = {
  LEAP_YEAR: '2024-02-29',
  NEW_YEAR: '2024-01-01',
  YEAR_END: '2024-12-31',
  MONTH_BOUNDARIES: [
    '2024-01-31', '2024-02-01', // January to February
    '2024-02-28', '2024-02-29', '2024-03-01', // February leap year
    '2024-04-30', '2024-05-01', // April to May
    '2024-12-31', '2025-01-01'  // Year boundary
  ]
};

/**
 * Mock timezone environment for testing
 */
export class TimezoneTestEnvironment {
  private originalIntl: typeof Intl;
  private originalDate: typeof Date;

  constructor() {
    this.originalIntl = global.Intl;
    this.originalDate = global.Date;
  }

  /**
   * Mock user's timezone for testing
   */
  mockUserTimezone(timezone: string): void {
    global.Intl = {
      ...this.originalIntl,
      DateTimeFormat: jest.fn().mockImplementation((locale, options) => ({
        resolvedOptions: () => ({ timeZone: timezone }),
        format: (date: Date) => {
          // Simple mock formatting - in real tests, use actual Intl formatting
          return date.toLocaleDateString('en-US', { 
            timeZone: timezone,
            ...options 
          });
        }
      }))
    } as any;
  }

  /**
   * Mock system date for consistent testing
   */
  mockSystemDate(fixedDate: string): void {
    const mockDate = new Date(fixedDate);
    global.Date = class extends Date {
      constructor(...args: any[]) {
        if (args.length === 0) {
          super(mockDate.getTime());
        } else {
          super(args[0], args[1], args[2], args[3], args[4], args[5], args[6]);
        }
      }
      
      static now() {
        return mockDate.getTime();
      }
    } as any;
  }

  /**
   * Restore original environment
   */
  restore(): void {
    global.Intl = this.originalIntl;
    global.Date = this.originalDate;
  }
}

/**
 * Generate test data for property-based testing
 */
export class TimezoneTestDataGenerator {
  /**
   * Generate random valid date string (YYYY-MM-DD)
   */
  static generateRandomDate(startYear = 2020, endYear = 2030): string {
    const year = Math.floor(Math.random() * (endYear - startYear + 1)) + startYear;
    const month = Math.floor(Math.random() * 12) + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const day = Math.floor(Math.random() * daysInMonth) + 1;
    
    return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
  }

  /**
   * Generate random timezone from test set
   */
  static generateRandomTimezone(): string {
    const timezones = TEST_TIMEZONES.map(tz => tz.timezone);
    return timezones[Math.floor(Math.random() * timezones.length)];
  }

  /**
   * Generate date range for testing
   */
  static generateDateRange(): { startDate: string; endDate: string } {
    const start = this.generateRandomDate();
    const startDateObj = new Date(start);
    
    // Add 1-30 days to start date
    const daysToAdd = Math.floor(Math.random() * 30) + 1;
    const endDateObj = new Date(startDateObj);
    endDateObj.setDate(startDateObj.getDate() + daysToAdd);
    
    const endDate = endDateObj.toISOString().split('T')[0];
    
    return { startDate: start, endDate };
  }

  /**
   * Generate DST transition dates for testing
   */
  static generateDSTTransitionDates(timezone: string): string[] {
    const testCase = TEST_TIMEZONES.find(tz => tz.timezone === timezone);
    if (!testCase?.dstTransition) {
      return [];
    }

    return [
      testCase.dstTransition.spring,
      testCase.dstTransition.fall
    ];
  }
}

/**
 * Assertion helpers for timezone testing
 */
export class TimezoneTestAssertions {
  /**
   * Assert that a date conversion preserves the intended date
   */
  static assertDatePreservation(
    originalDate: string,
    timezone: string,
    converter: TimezoneConverter
  ): void {
    const utcDate = converter.localDateToUTC(originalDate, timezone);
    const backToLocal = converter.utcToLocalDate(utcDate, timezone);
    
    expect(backToLocal).toBe(originalDate);
  }

  /**
   * Assert that UTC storage is correct for a given local date and timezone
   */
  static assertUTCStorage(
    localDate: string,
    timezone: string,
    expectedUTCDate: Date,
    converter: TimezoneConverter
  ): void {
    const result = converter.localDateToUTC(localDate, timezone);
    
    expect(result.getUTCFullYear()).toBe(expectedUTCDate.getUTCFullYear());
    expect(result.getUTCMonth()).toBe(expectedUTCDate.getUTCMonth());
    expect(result.getUTCDate()).toBe(expectedUTCDate.getUTCDate());
  }

  /**
   * Assert that date range conversion maintains proper boundaries
   */
  static assertDateRangeBoundaries(
    startDate: string,
    endDate: string,
    timezone: string,
    converter: TimezoneConverter
  ): void {
    const range = converter.dateRangeToUTC(startDate, endDate, timezone);
    
    // Start should be beginning of start date (can vary by timezone)
    expect(range.startUTC).toBeInstanceOf(Date);
    expect(range.startUTC.getUTCMinutes()).toBe(0);
    expect(range.startUTC.getUTCSeconds()).toBe(0);
    
    // End should be end of end date (23:59:59.999 in the target timezone)
    // The actual UTC hour will depend on the timezone offset
    expect(range.endUTC).toBeInstanceOf(Date);
    expect(range.endUTC.getUTCMinutes()).toBe(59);
    expect(range.endUTC.getUTCSeconds()).toBe(59);
    expect(range.endUTC.getUTCMilliseconds()).toBe(999);
    
    // Start should be before end
    expect(range.startUTC.getTime()).toBeLessThan(range.endUTC.getTime());
    
    // Verify the range represents the correct dates when converted back
    const backToStartLocal = converter.utcToLocalDate(range.startUTC, timezone);
    const backToEndLocal = converter.utcToLocalDate(range.endUTC, timezone);
    
    expect(backToStartLocal).toBe(startDate);
    expect(backToEndLocal).toBe(endDate);
  }
}

/**
 * Test suite runner for comprehensive timezone testing
 */
export class TimezoneTestSuite {
  private converter: TimezoneConverter;
  private environment: TimezoneTestEnvironment;

  constructor() {
    this.converter = new TimezoneConverter();
    this.environment = new TimezoneTestEnvironment();
  }

  /**
   * Run all timezone conversion tests
   */
  runConversionTests(): void {
    describe('Timezone Conversion Tests', () => {
      afterEach(() => {
        this.environment.restore();
      });

      DATE_CONVERSION_TEST_CASES.forEach(testCase => {
        it(testCase.description, () => {
          TimezoneTestAssertions.assertDatePreservation(
            testCase.localDate,
            testCase.timezone,
            this.converter
          );
        });
      });
    });
  }

  /**
   * Run DST transition tests
   */
  runDSTTests(): void {
    describe('DST Transition Tests', () => {
      DST_TRANSITION_TEST_CASES.forEach(testCase => {
        it(`should handle DST transition in ${testCase.timezone}`, () => {
          // Test before DST
          TimezoneTestAssertions.assertDatePreservation(
            testCase.beforeDST.localDate,
            testCase.timezone,
            this.converter
          );

          // Test after DST
          TimezoneTestAssertions.assertDatePreservation(
            testCase.afterDST.localDate,
            testCase.timezone,
            this.converter
          );
        });
      });
    });
  }

  /**
   * Run edge case tests
   */
  runEdgeCaseTests(): void {
    describe('Edge Case Tests', () => {
      EDGE_CASE_DATES.MONTH_BOUNDARIES.forEach(date => {
        it(`should handle month boundary date ${date}`, () => {
          TEST_TIMEZONES.forEach(tz => {
            TimezoneTestAssertions.assertDatePreservation(
              date,
              tz.timezone,
              this.converter
            );
          });
        });
      });

      it('should handle leap year date', () => {
        TEST_TIMEZONES.forEach(tz => {
          TimezoneTestAssertions.assertDatePreservation(
            EDGE_CASE_DATES.LEAP_YEAR,
            tz.timezone,
            this.converter
          );
        });
      });
    });
  }
}