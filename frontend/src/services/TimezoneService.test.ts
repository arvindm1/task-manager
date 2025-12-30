import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { TimezoneService } from './TimezoneService';

describe('TimezoneService', () => {
  let service: TimezoneService;

  beforeEach(() => {
    // Clear any cached timezone
    TimezoneService.getInstance().clearCache();
    service = TimezoneService.getInstance();
  });

  describe('getUserTimezone', () => {
    it('should detect user timezone using browser API', () => {
      // Mock Intl.DateTimeFormat
      const mockResolvedOptions = vi.fn().mockReturnValue({
        timeZone: 'America/New_York'
      });
      
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => ({
          resolvedOptions: mockResolvedOptions
        }))
      } as any;

      const timezone = service.getUserTimezone();
      expect(timezone).toBe('America/New_York');
    });

    it('should fallback to UTC when detection fails', () => {
      // Mock Intl.DateTimeFormat to throw an error
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => {
          throw new Error('Detection failed');
        })
      } as any;

      const timezone = service.getUserTimezone();
      expect(timezone).toBe('UTC');
    });

    it('should cache timezone after first detection', () => {
      const mockResolvedOptions = vi.fn().mockReturnValue({
        timeZone: 'Europe/London'
      });
      
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => ({
          resolvedOptions: mockResolvedOptions
        }))
      } as any;

      // First call
      const timezone1 = service.getUserTimezone();
      // Second call
      const timezone2 = service.getUserTimezone();

      expect(timezone1).toBe('Europe/London');
      expect(timezone2).toBe('Europe/London');
      // Should only call the API once due to caching
      expect(mockResolvedOptions).toHaveBeenCalledTimes(1);
    });
  });

  describe('formatDateForPicker', () => {
    it('should format UTC date for date picker input', () => {
      const utcDate = '2024-12-30T05:00:00.000Z';
      
      // Mock the formatting
      const mockFormat = vi.fn().mockReturnValue('2024-12-30');
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => ({
          format: mockFormat
        }))
      } as any;

      const result = service.formatDateForPicker(utcDate, 'America/New_York');
      expect(result).toBe('2024-12-30');
    });

    it('should handle empty date string', () => {
      const result = service.formatDateForPicker('');
      expect(result).toBe('');
    });

    it('should fallback gracefully on formatting error', () => {
      // Mock Intl.DateTimeFormat to throw an error
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => {
          throw new Error('Formatting failed');
        })
      } as any;

      const result = service.formatDateForPicker('2024-12-30T00:00:00.000Z');
      // Should fallback to extracting date part from ISO string
      expect(result).toBe('2024-12-30');
    });
  });

  describe('getCurrentDate', () => {
    it('should return current date in YYYY-MM-DD format', () => {
      // Mock the formatting
      const mockFormat = vi.fn().mockReturnValue('2024-12-30');
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => ({
          format: mockFormat
        }))
      } as any;

      const result = service.getCurrentDate('UTC');
      expect(result).toBe('2024-12-30');
    });
  });

  describe('formatDateForDisplay', () => {
    it('should format date for user-friendly display', () => {
      const mockFormat = vi.fn().mockReturnValue('Dec 30, 2024');
      global.Intl = {
        ...global.Intl,
        DateTimeFormat: vi.fn().mockImplementation(() => ({
          format: mockFormat
        }))
      } as any;

      const result = service.formatDateForDisplay('2024-12-30T00:00:00.000Z', 'UTC');
      expect(result).toBe('Dec 30, 2024');
    });

    it('should handle empty date string', () => {
      const result = service.formatDateForDisplay('');
      expect(result).toBe('');
    });
  });

  describe('localDateToDate', () => {
    it('should convert local date string to Date object', () => {
      const result = service.localDateToDate('2024-12-30');
      
      expect(result).toBeInstanceOf(Date);
      expect(result?.getFullYear()).toBe(2024);
      expect(result?.getMonth()).toBe(11); // December (0-indexed)
      expect(result?.getDate()).toBe(30);
    });

    it('should return null for empty date string', () => {
      const result = service.localDateToDate('');
      expect(result).toBeNull();
    });

    it('should return null for invalid date format', () => {
      const result = service.localDateToDate('invalid-date');
      expect(result).toBeNull();
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 8: Timezone Detection Reliability
     * For any user accessing the application, the system should correctly detect and use their timezone for date conversions.
     * Validates: Requirements 5.1, 5.2
     */
    it('Property 8: Timezone Detection Reliability - should consistently detect and use timezones', () => {
      // Generate valid IANA timezone strings for testing
      const timezoneArbitrary = fc.constantFrom(
        'UTC',
        'America/New_York',
        'America/Los_Angeles',
        'America/Chicago',
        'America/Denver',
        'Europe/London',
        'Europe/Paris',
        'Europe/Berlin',
        'Asia/Tokyo',
        'Asia/Shanghai',
        'Australia/Sydney'
      );

      // Generate test dates in ISO format
      const dateArbitrary = fc.record({
        year: fc.integer({ min: 2020, max: 2030 }),
        month: fc.integer({ min: 1, max: 12 }),
        day: fc.integer({ min: 1, max: 28 }) // Use 28 to avoid leap year issues
      }).map(({ year, month, day }) => {
        const monthStr = month.toString().padStart(2, '0');
        const dayStr = day.toString().padStart(2, '0');
        return `${year}-${monthStr}-${dayStr}T12:00:00.000Z`;
      });

      fc.assert(
        fc.property(
          timezoneArbitrary,
          dateArbitrary,
          (mockTimezone, testDate) => {
            // Clear cache before each test
            service.clearCache();

            // Mock Intl.DateTimeFormat to return our test timezone
            const mockResolvedOptions = vi.fn().mockReturnValue({
              timeZone: mockTimezone
            });
            
            const mockFormat = vi.fn().mockImplementation((date) => {
              // Simple mock formatting that returns YYYY-MM-DD for date picker
              if (date instanceof Date) {
                return date.toISOString().split('T')[0];
              }
              return '2024-01-01';
            });

            global.Intl = {
              ...global.Intl,
              DateTimeFormat: vi.fn().mockImplementation((locale, options) => {
                // If it's for timezone detection (no options or minimal options)
                if (!options || Object.keys(options).length === 0) {
                  return {
                    resolvedOptions: mockResolvedOptions
                  };
                }
                // If it's for formatting (has timeZone option)
                return {
                  format: mockFormat,
                  resolvedOptions: mockResolvedOptions
                };
              })
            } as any;

            // Test timezone detection (Requirement 5.1)
            const detectedTimezone = service.getUserTimezone();
            
            // Should detect the mocked timezone correctly
            expect(detectedTimezone).toBe(mockTimezone);

            // Test that timezone is used for date conversions (Requirement 5.2)
            const formattedDate = service.formatDateForPicker(testDate, mockTimezone);
            
            // Should return a valid YYYY-MM-DD format
            expect(formattedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

            // Test that detection info includes the correct timezone
            const detectionInfo = service.getTimezoneDetectionInfo();
            expect(detectionInfo.timezone).toBe(mockTimezone);
            expect(detectionInfo.isDetected).toBe(true);
            expect(detectionInfo.fallbackUsed).toBe(false);

            // Test caching behavior - second call should return same result
            const cachedTimezone = service.getUserTimezone();
            expect(cachedTimezone).toBe(mockTimezone);

            // Test that current date uses the detected timezone
            const currentDate = service.getCurrentDate();
            expect(currentDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

            return true;
          }
        ),
        { numRuns: 100 } // Run 100 iterations as specified in design
      );
    });

    /**
     * Property 8 Extended: Fallback behavior when timezone detection fails
     * Tests that the system gracefully handles timezone detection failures
     */
    it('Property 8 Extended: Fallback behavior consistency when detection fails', () => {
      // Generate different types of detection failures
      const failureTypeArbitrary = fc.constantFrom(
        'throw_error',
        'return_invalid',
        'return_undefined',
        'intl_unavailable'
      );

      const dateArbitrary = fc.record({
        year: fc.integer({ min: 2020, max: 2030 }),
        month: fc.integer({ min: 1, max: 12 }),
        day: fc.integer({ min: 1, max: 28 })
      }).map(({ year, month, day }) => {
        const monthStr = month.toString().padStart(2, '0');
        const dayStr = day.toString().padStart(2, '0');
        return `${year}-${monthStr}-${dayStr}T12:00:00.000Z`;
      });

      fc.assert(
        fc.property(
          failureTypeArbitrary,
          dateArbitrary,
          (failureType, testDate) => {
            // Clear cache before each test
            service.clearCache();

            // Mock different failure scenarios
            switch (failureType) {
              case 'throw_error':
                global.Intl = {
                  ...global.Intl,
                  DateTimeFormat: vi.fn().mockImplementation(() => {
                    throw new Error('Detection failed');
                  })
                } as any;
                break;

              case 'return_invalid':
                // Mock navigator.language to prevent fallback detection
                if (typeof global.navigator === 'undefined') {
                  (global as any).navigator = {};
                }
                Object.defineProperty(global.navigator, 'language', {
                  value: undefined,
                  configurable: true
                });
                
                global.Intl = {
                  ...global.Intl,
                  DateTimeFormat: vi.fn().mockImplementation((locale, options) => {
                    // If trying to validate an invalid timezone, throw an error
                    if (options && options.timeZone === 'Invalid/Timezone') {
                      throw new Error('Invalid timezone');
                    }
                    // For timezone detection (no options or minimal options)
                    if (!options || Object.keys(options).length === 0) {
                      return {
                        resolvedOptions: vi.fn().mockReturnValue({ timeZone: 'Invalid/Timezone' })
                      };
                    }
                    // For other formatting operations
                    return {
                      format: vi.fn().mockReturnValue('2024-01-01'),
                      resolvedOptions: vi.fn().mockReturnValue({ timeZone: 'UTC' })
                    };
                  })
                } as any;
                break;

              case 'return_undefined':
                // Mock navigator.language to prevent fallback detection
                if (typeof global.navigator === 'undefined') {
                  (global as any).navigator = {};
                }
                Object.defineProperty(global.navigator, 'language', {
                  value: undefined,
                  configurable: true
                });
                
                global.Intl = {
                  ...global.Intl,
                  DateTimeFormat: vi.fn().mockImplementation((locale, options) => {
                    // If trying to validate with undefined timezone, throw an error
                    if (options && options.timeZone === undefined) {
                      throw new Error('Undefined timezone');
                    }
                    // For timezone detection (no options or minimal options)
                    if (!options || Object.keys(options).length === 0) {
                      return {
                        resolvedOptions: vi.fn().mockReturnValue({ timeZone: undefined })
                      };
                    }
                    // For other formatting operations
                    return {
                      format: vi.fn().mockReturnValue('2024-01-01'),
                      resolvedOptions: vi.fn().mockReturnValue({ timeZone: 'UTC' })
                    };
                  })
                } as any;
                break;

              case 'intl_unavailable':
                // Temporarily remove Intl
                const originalIntl = global.Intl;
                delete (global as any).Intl;
                
                // Test and restore
                const timezone = service.getUserTimezone();
                global.Intl = originalIntl;
                
                // Should fallback to UTC
                expect(timezone).toBe('UTC');
                return true;
            }

            // Test that fallback behavior is consistent (Requirement 5.4)
            const detectedTimezone = service.getUserTimezone();
            
            // Should always fallback to UTC when detection fails
            expect(detectedTimezone).toBe('UTC');

            // Test that detection info reflects the fallback
            const detectionInfo = service.getTimezoneDetectionInfo();
            expect(detectionInfo.timezone).toBe('UTC');
            expect(detectionInfo.fallbackUsed).toBe(true);

            // Test that date formatting still works with fallback
            const formattedDate = service.formatDateForPicker(testDate);
            expect(formattedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

            // Test that health check identifies the issue
            const healthCheck = service.checkTimezoneHealth();
            expect(healthCheck.isHealthy).toBe(false);
            expect(healthCheck.timezone).toBe('UTC');
            expect(healthCheck.issues.length).toBeGreaterThan(0);

            return true;
          }
        ),
        { numRuns: 50 } // Fewer runs for failure scenarios
      );
    });
  });
});