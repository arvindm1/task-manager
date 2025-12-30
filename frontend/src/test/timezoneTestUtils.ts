/**
 * Frontend Timezone Test Utilities
 * 
 * Provides utilities for testing timezone-related functionality in the frontend,
 * including mocking browser APIs and testing UI components with different timezones.
 */

import { vi } from 'vitest';
import { TimezoneService } from '../services/TimezoneService';

export interface FrontendTimezoneTestCase {
  timezone: string;
  displayName: string;
  mockUserAgent?: string;
  expectedFormats: {
    datePickerFormat: string; // YYYY-MM-DD
    displayFormat: string;    // User-friendly format
  };
}

export interface UITestCase {
  scenario: string;
  userTimezone: string;
  inputDate: string;
  expectedDisplayDate: string;
  expectedPickerValue: string;
}

/**
 * Frontend-specific timezone test cases
 */
export const FRONTEND_TIMEZONE_TEST_CASES: FrontendTimezoneTestCase[] = [
  {
    timezone: 'America/New_York',
    displayName: 'Eastern Time',
    expectedFormats: {
      datePickerFormat: '2024-12-30',
      displayFormat: 'Dec 30, 2024'
    }
  },
  {
    timezone: 'Europe/London',
    displayName: 'Greenwich Mean Time',
    expectedFormats: {
      datePickerFormat: '2024-12-30',
      displayFormat: '30 Dec 2024'
    }
  },
  {
    timezone: 'Asia/Tokyo',
    displayName: 'Japan Standard Time',
    expectedFormats: {
      datePickerFormat: '2024-12-30',
      displayFormat: '2024年12月30日'
    }
  }
];

/**
 * UI interaction test cases
 */
export const UI_TEST_CASES: UITestCase[] = [
  {
    scenario: 'User in EST selects date',
    userTimezone: 'America/New_York',
    inputDate: '2024-12-30',
    expectedDisplayDate: 'Dec 30, 2024',
    expectedPickerValue: '2024-12-30'
  },
  {
    scenario: 'User in JST selects date',
    userTimezone: 'Asia/Tokyo',
    inputDate: '2024-12-30',
    expectedDisplayDate: '2024年12月30日',
    expectedPickerValue: '2024-12-30'
  },
  {
    scenario: 'UTC user selects date',
    userTimezone: 'UTC',
    inputDate: '2024-12-30',
    expectedDisplayDate: 'Dec 30, 2024',
    expectedPickerValue: '2024-12-30'
  }
];

/**
 * Mock browser environment for timezone testing
 */
export class BrowserTimezoneTestEnvironment {
  private originalIntl: typeof Intl;
  private originalNavigator: typeof navigator;
  private originalDate: typeof Date;

  constructor() {
    this.originalIntl = global.Intl;
    this.originalNavigator = global.navigator;
    this.originalDate = global.Date;
  }

  /**
   * Mock browser timezone detection
   */
  mockBrowserTimezone(timezone: string): void {
    global.Intl = {
      ...this.originalIntl,
      DateTimeFormat: vi.fn().mockImplementation((locales, options) => {
        const actualFormatter = new this.originalIntl.DateTimeFormat(locales, {
          ...options,
          timeZone: timezone
        });
        
        return {
          resolvedOptions: () => ({ 
            ...actualFormatter.resolvedOptions(),
            timeZone: timezone 
          }),
          format: (date: Date) => actualFormatter.format(date),
          formatToParts: (date: Date) => actualFormatter.formatToParts(date)
        };
      })
    } as any;
  }

  /**
   * Mock browser locale
   */
  mockBrowserLocale(locale: string): void {
    Object.defineProperty(global.navigator, 'language', {
      value: locale,
      configurable: true
    });

    Object.defineProperty(global.navigator, 'languages', {
      value: [locale],
      configurable: true
    });
  }

  /**
   * Mock system time for consistent testing
   */
  mockSystemTime(fixedTime: string): void {
    const mockTime = new Date(fixedTime);
    vi.setSystemTime(mockTime);
  }

  /**
   * Mock timezone detection failure
   */
  mockTimezoneDetectionFailure(): void {
    global.Intl = {
      ...this.originalIntl,
      DateTimeFormat: vi.fn().mockImplementation(() => {
        throw new Error('Timezone detection failed');
      })
    } as any;
  }

  /**
   * Restore original browser environment
   */
  restore(): void {
    global.Intl = this.originalIntl;
    global.navigator = this.originalNavigator;
    global.Date = this.originalDate;
    vi.useRealTimers();
  }
}

/**
 * Date picker test utilities
 */
export class DatePickerTestUtils {
  /**
   * Simulate date picker input change
   */
  static simulateDatePickerChange(
    element: HTMLInputElement,
    newValue: string
  ): void {
    element.value = newValue;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Validate date picker value format
   */
  static validateDatePickerFormat(value: string): boolean {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    return dateRegex.test(value);
  }

  /**
   * Create mock date picker element
   */
  static createMockDatePicker(initialValue = ''): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'date';
    input.value = initialValue;
    return input;
  }
}

/**
 * API request test utilities
 */
export class APITimezoneTestUtils {
  /**
   * Mock API response with timezone-converted dates
   */
  static mockAPIResponse(
    originalDates: { startDate: string; endDate?: string },
    userTimezone: string
  ) {
    return {
      id: 'test-task-id',
      description: 'Test task',
      startDate: originalDates.startDate,
      endDate: originalDates.endDate,
      progress: 0,
      status: 'NOT_STARTED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Validate API request includes timezone information
   */
  static validateTimezoneInRequest(requestBody: any): boolean {
    return typeof requestBody.timezone === 'string' && 
           requestBody.timezone.length > 0;
  }

  /**
   * Mock fetch with timezone-aware responses
   */
  static mockFetchWithTimezone(timezone: string) {
    return vi.fn().mockImplementation((url: string, options: any) => {
      const body = options?.body ? JSON.parse(options.body) : {};
      
      // Simulate server processing with timezone
      const response = {
        ok: true,
        json: () => Promise.resolve({
          ...body,
          id: 'mock-id',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        })
      };

      return Promise.resolve(response);
    });
  }
}

/**
 * Component testing utilities
 */
export class ComponentTimezoneTestUtils {
  /**
   * Setup component test with specific timezone
   */
  static setupComponentTest(timezone: string) {
    const environment = new BrowserTimezoneTestEnvironment();
    environment.mockBrowserTimezone(timezone);
    
    // Clear TimezoneService cache to ensure fresh detection
    TimezoneService.getInstance().clearCache();
    
    return {
      environment,
      cleanup: () => environment.restore()
    };
  }

  /**
   * Test date consistency across component lifecycle
   */
  static async testDateConsistency(
    renderComponent: (props: any) => any,
    initialDate: string,
    timezone: string
  ) {
    const { environment, cleanup } = this.setupComponentTest(timezone);
    
    try {
      // Render component with initial date
      const component = renderComponent({ 
        initialDate,
        timezone 
      });
      
      // Verify initial display
      const displayedDate = component.getDisplayedDate();
      expect(displayedDate).toBe(initialDate);
      
      // Simulate user interaction
      component.selectDate(initialDate);
      
      // Verify consistency after interaction
      const finalDate = component.getSelectedDate();
      expect(finalDate).toBe(initialDate);
      
      return { success: true, displayedDate, finalDate };
    } finally {
      cleanup();
    }
  }
}

/**
 * Property-based test generators for frontend
 */
export class FrontendTimezoneTestGenerator {
  /**
   * Generate random timezone from common browser timezones
   */
  static generateBrowserTimezone(): string {
    const commonTimezones = [
      'UTC',
      'America/New_York',
      'America/Los_Angeles',
      'America/Chicago',
      'Europe/London',
      'Europe/Paris',
      'Europe/Berlin',
      'Asia/Tokyo',
      'Asia/Shanghai',
      'Australia/Sydney'
    ];
    
    return commonTimezones[Math.floor(Math.random() * commonTimezones.length)];
  }

  /**
   * Generate random locale for testing
   */
  static generateBrowserLocale(): string {
    const commonLocales = [
      'en-US',
      'en-GB',
      'fr-FR',
      'de-DE',
      'ja-JP',
      'zh-CN',
      'es-ES',
      'it-IT'
    ];
    
    return commonLocales[Math.floor(Math.random() * commonLocales.length)];
  }

  /**
   * Generate test scenario for UI testing
   */
  static generateUITestScenario(): UITestCase {
    const timezone = this.generateBrowserTimezone();
    const date = this.generateRandomDate();
    
    return {
      scenario: `Random test: ${timezone} with ${date}`,
      userTimezone: timezone,
      inputDate: date,
      expectedDisplayDate: date, // Simplified for testing
      expectedPickerValue: date
    };
  }

  /**
   * Generate random date string
   */
  private static generateRandomDate(): string {
    const year = 2024;
    const month = Math.floor(Math.random() * 12) + 1;
    const day = Math.floor(Math.random() * 28) + 1; // Safe day range
    
    return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
  }
}

/**
 * Cross-timezone validation utilities
 */
export class CrossTimezoneValidator {
  /**
   * Validate that the same date is preserved across different user timezones
   */
  static validateDatePreservationAcrossTimezones(
    originalDate: string,
    timezones: string[]
  ): { timezone: string; preserved: boolean; actualDate: string }[] {
    return timezones.map(timezone => {
      const environment = new BrowserTimezoneTestEnvironment();
      environment.mockBrowserTimezone(timezone);
      
      try {
        const service = TimezoneService.getInstance();
        service.clearCache();
        
        // Simulate the date going through the system
        const dateObj = service.localDateToDate(originalDate);
        const backToString = dateObj ? service.formatDateForPicker(
          dateObj.toISOString(), 
          timezone
        ) : '';
        
        return {
          timezone,
          preserved: backToString === originalDate,
          actualDate: backToString
        };
      } finally {
        environment.restore();
      }
    });
  }

  /**
   * Validate API request consistency across timezones
   */
  static validateAPIConsistencyAcrossTimezones(
    testDate: string,
    timezones: string[]
  ): { timezone: string; consistent: boolean; requestData: any }[] {
    return timezones.map(timezone => {
      const environment = new BrowserTimezoneTestEnvironment();
      environment.mockBrowserTimezone(timezone);
      
      try {
        const service = TimezoneService.getInstance();
        service.clearCache();
        
        // Simulate creating API request data
        const requestData = {
          startDate: testDate,
          timezone: service.getUserTimezone()
        };
        
        return {
          timezone,
          consistent: requestData.timezone === timezone && 
                     requestData.startDate === testDate,
          requestData
        };
      } finally {
        environment.restore();
      }
    });
  }
}