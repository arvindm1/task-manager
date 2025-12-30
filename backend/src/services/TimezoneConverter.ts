import { toZonedTime, fromZonedTime, format } from 'date-fns-tz';
import { parseISO, isValid, isLeapYear } from 'date-fns';

/**
 * Custom error class for timezone-related errors
 */
export class TimezoneError extends Error {
  constructor(
    message: string,
    public code: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'TimezoneError';
  }
}

/**
 * Service for handling timezone conversions between local dates and UTC timestamps
 * Ensures user-selected dates are preserved correctly across timezone boundaries
 */
export class TimezoneConverter {
  /**
   * Convert a local date (YYYY-MM-DD format) to UTC timestamp
   * The resulting UTC timestamp represents the start of the day in the user's timezone
   * 
   * @param localDate - Date in YYYY-MM-DD format (e.g., "2024-12-30")
   * @param timezone - IANA timezone string (e.g., "America/New_York")
   * @returns UTC Date object representing the start of the day in the user's timezone
   * @throws TimezoneError for invalid inputs or conversion failures
   */
  localDateToUTC(localDate: string, timezone: string): Date {
    // Validate input date format
    if (!this.isValidDateString(localDate)) {
      throw new TimezoneError(
        `Invalid date format: ${localDate}. Expected YYYY-MM-DD format.`,
        'INVALID_DATE_FORMAT'
      );
    }

    // Validate timezone
    if (!this.isValidTimezone(timezone)) {
      throw new TimezoneError(
        `Invalid timezone: ${timezone}. Expected IANA timezone string.`,
        'INVALID_TIMEZONE'
      );
    }

    // Additional date validation (leap year, month boundaries, etc.)
    const dateValidationError = this.validateDateComponents(localDate);
    if (dateValidationError) {
      throw new TimezoneError(dateValidationError, 'INVALID_DATE');
    }

    try {
      // Create a date object representing the start of the day in the user's timezone
      // We append 'T00:00:00' to ensure we're working with the start of the day
      const localDateTime = `${localDate}T00:00:00`;
      
      // Convert the local date/time to UTC, preserving the user's intended date
      const utcDate = fromZonedTime(localDateTime, timezone);
      
      // Validate the result
      if (!isValid(utcDate)) {
        throw new TimezoneError(
          'Conversion resulted in invalid date',
          'CONVERSION_FAILED'
        );
      }
      
      return utcDate;
    } catch (error) {
      if (error instanceof TimezoneError) {
        throw error;
      }
      
      // Handle DST transition edge cases
      if (error instanceof Error && error.message.includes('Invalid time')) {
        throw new TimezoneError(
          `Date falls within DST transition gap in timezone ${timezone}. Please select a different date.`,
          'DST_TRANSITION_ERROR',
          error
        );
      }
      
      throw new TimezoneError(
        `Failed to convert local date to UTC: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CONVERSION_ERROR',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Convert a UTC timestamp to local date (YYYY-MM-DD format) in user's timezone
   * 
   * @param utcDate - UTC Date object
   * @param timezone - IANA timezone string (e.g., "America/New_York")
   * @returns Date string in YYYY-MM-DD format in the user's timezone
   * @throws TimezoneError for invalid inputs or conversion failures
   */
  utcToLocalDate(utcDate: Date, timezone: string): string {
    // Validate input date
    if (!isValid(utcDate)) {
      throw new TimezoneError('Invalid UTC date provided', 'INVALID_UTC_DATE');
    }

    // Validate timezone
    if (!this.isValidTimezone(timezone)) {
      throw new TimezoneError(
        `Invalid timezone: ${timezone}. Expected IANA timezone string.`,
        'INVALID_TIMEZONE'
      );
    }

    try {
      // Convert UTC date to the user's timezone
      const zonedDate = toZonedTime(utcDate, timezone);
      
      // Format as YYYY-MM-DD
      const result = format(zonedDate, 'yyyy-MM-dd', { timeZone: timezone });
      
      // Validate the result format
      if (!this.isValidDateString(result)) {
        throw new TimezoneError(
          'Conversion resulted in invalid date format',
          'CONVERSION_FAILED'
        );
      }
      
      return result;
    } catch (error) {
      if (error instanceof TimezoneError) {
        throw error;
      }
      
      throw new TimezoneError(
        `Failed to convert UTC to local date: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CONVERSION_ERROR',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Convert date range (start and end dates) to UTC timestamps for database queries
   * Both dates are converted to represent the full day range in the user's timezone
   * 
   * @param startDate - Start date in YYYY-MM-DD format
   * @param endDate - End date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns Object with startUTC (start of start date) and endUTC (end of end date) in UTC
   * @throws TimezoneError for invalid inputs or conversion failures
   */
  dateRangeToUTC(startDate: string, endDate: string, timezone: string): {
    startUTC: Date;
    endUTC: Date;
  } {
    // Validate input dates
    if (!this.isValidDateString(startDate)) {
      throw new TimezoneError(
        `Invalid start date format: ${startDate}. Expected YYYY-MM-DD format.`,
        'INVALID_DATE_FORMAT'
      );
    }
    if (!this.isValidDateString(endDate)) {
      throw new TimezoneError(
        `Invalid end date format: ${endDate}. Expected YYYY-MM-DD format.`,
        'INVALID_DATE_FORMAT'
      );
    }

    // Validate timezone
    if (!this.isValidTimezone(timezone)) {
      throw new TimezoneError(
        `Invalid timezone: ${timezone}. Expected IANA timezone string.`,
        'INVALID_TIMEZONE'
      );
    }

    // Validate date range logic
    if (startDate > endDate) {
      throw new TimezoneError(
        `Start date (${startDate}) must be before or equal to end date (${endDate})`,
        'INVALID_DATE_RANGE'
      );
    }

    try {
      // Convert start date to UTC (start of day)
      const startUTC = this.localDateToUTC(startDate, timezone);
      
      // Convert end date to UTC (end of day)
      // For end date, we want the end of the day (23:59:59.999)
      const endDateTime = `${endDate}T23:59:59.999`;
      const endUTC = fromZonedTime(endDateTime, timezone);
      
      // Validate results
      if (!isValid(startUTC) || !isValid(endUTC)) {
        throw new TimezoneError(
          'Date range conversion resulted in invalid dates',
          'CONVERSION_FAILED'
        );
      }
      
      return {
        startUTC,
        endUTC
      };
    } catch (error) {
      if (error instanceof TimezoneError) {
        throw error;
      }
      
      throw new TimezoneError(
        `Failed to convert date range to UTC: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CONVERSION_ERROR',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Validate if a string is in valid YYYY-MM-DD format
   * 
   * @param dateString - Date string to validate
   * @returns true if valid, false otherwise
   */
  private isValidDateString(dateString: string): boolean {
    // Check format with regex
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(dateString)) {
      return false;
    }

    // Check if it's a valid date
    const date = parseISO(dateString);
    return isValid(date);
  }

  /**
   * Validate date components for edge cases like leap years, invalid months, etc.
   * 
   * @param dateString - Date string in YYYY-MM-DD format
   * @returns Error message if invalid, null if valid
   */
  private validateDateComponents(dateString: string): string | null {
    const [yearStr, monthStr, dayStr] = dateString.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const day = parseInt(dayStr, 10);

    // Validate year range (reasonable bounds)
    if (year < 1900 || year > 2100) {
      return `Year ${year} is outside valid range (1900-2100)`;
    }

    // Validate month
    if (month < 1 || month > 12) {
      return `Month ${month} is invalid. Must be between 1 and 12`;
    }

    // Validate day based on month and leap year
    const daysInMonth = this.getDaysInMonth(year, month);
    if (day < 1 || day > daysInMonth) {
      return `Day ${day} is invalid for ${year}-${monthStr}. Month has ${daysInMonth} days`;
    }

    // Special validation for February 29 in non-leap years
    if (month === 2 && day === 29 && !isLeapYear(new Date(year, 0, 1))) {
      return `February 29, ${year} is invalid. ${year} is not a leap year`;
    }

    return null;
  }

  /**
   * Get the number of days in a specific month and year
   * 
   * @param year - Year
   * @param month - Month (1-12)
   * @returns Number of days in the month
   */
  private getDaysInMonth(year: number, month: number): number {
    // Create date for the first day of the next month, then subtract one day
    return new Date(year, month, 0).getDate();
  }

  /**
   * Validate if a timezone string is a valid IANA timezone
   * 
   * @param timezone - Timezone string to validate
   * @returns true if valid, false otherwise
   */
  private isValidTimezone(timezone: string): boolean {
    if (!timezone || typeof timezone !== 'string') {
      return false;
    }

    try {
      // Try to create a date in the timezone - this will throw if invalid
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Safe timezone conversion with fallback behavior
   * Attempts conversion and falls back to UTC if it fails
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns Object with converted date and whether fallback was used
   */
  safeLocalDateToUTC(localDate: string, timezone: string): {
    date: Date;
    usedFallback: boolean;
    fallbackReason?: string;
  } {
    try {
      const date = this.localDateToUTC(localDate, timezone);
      return { date, usedFallback: false };
    } catch (error) {
      console.warn(`Timezone conversion failed, falling back to UTC:`, error);
      
      try {
        // Fallback to UTC conversion
        const date = this.localDateToUTC(localDate, 'UTC');
        return {
          date,
          usedFallback: true,
          fallbackReason: error instanceof TimezoneError ? error.message : 'Unknown error'
        };
      } catch (fallbackError) {
        // If even UTC fails, there's a fundamental issue with the date
        throw new TimezoneError(
          `Date conversion failed even with UTC fallback: ${localDate}`,
          'FALLBACK_FAILED',
          fallbackError instanceof Error ? fallbackError : undefined
        );
      }
    }
  }

  /**
   * Check if a date falls within a DST transition period
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns True if the date might have DST issues
   */
  isDSTTransitionDate(localDate: string, timezone: string): boolean {
    if (!this.isValidDateString(localDate) || !this.isValidTimezone(timezone)) {
      return false;
    }

    try {
      // Check if converting the date at different times of day produces different UTC offsets
      const morning = fromZonedTime(`${localDate}T06:00:00`, timezone);
      const evening = fromZonedTime(`${localDate}T18:00:00`, timezone);
      
      // If the UTC offset changes significantly, it's likely a DST transition
      const timeDiff = Math.abs(evening.getTime() - morning.getTime());
      const expectedDiff = 12 * 60 * 60 * 1000; // 12 hours in milliseconds
      
      // Allow for some variance but detect significant changes
      return Math.abs(timeDiff - expectedDiff) > (2 * 60 * 60 * 1000); // 2 hour variance
    } catch {
      return false;
    }
  }

  /**
   * Handle DST transition dates by finding a safe time that exists
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns Safe UTC date that avoids DST gaps
   */
  handleDSTTransition(localDate: string, timezone: string): Date {
    if (!this.isValidDateString(localDate) || !this.isValidTimezone(timezone)) {
      throw new TimezoneError(
        'Invalid date or timezone for DST handling',
        'INVALID_INPUT'
      );
    }

    // Try different times of day to find one that works
    const timesToTry = [
      '00:00:00', // Start of day (preferred)
      '01:00:00', // After potential spring forward
      '02:00:00', // After most DST transitions
      '03:00:00', // Safe time
      '12:00:00', // Noon (very safe)
    ];

    for (const time of timesToTry) {
      try {
        const localDateTime = `${localDate}T${time}`;
        const utcDate = fromZonedTime(localDateTime, timezone);
        
        // Verify the conversion worked correctly
        if (isValid(utcDate)) {
          // Double-check by converting back
          const backToLocal = this.utcToLocalDate(utcDate, timezone);
          if (backToLocal === localDate) {
            return utcDate;
          }
        }
      } catch (error) {
        // This time doesn't work, try the next one
        continue;
      }
    }

    // If all times fail, there's a serious issue
    throw new TimezoneError(
      `Unable to find valid time for date ${localDate} in timezone ${timezone}. This may be due to a DST transition.`,
      'DST_TRANSITION_ERROR'
    );
  }

  /**
   * Validate leap year dates and handle February 29th edge cases
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @returns Validation result with potential corrections
   */
  validateAndCorrectLeapYear(localDate: string): {
    isValid: boolean;
    correctedDate?: string;
    warning?: string;
  } {
    if (!this.isValidDateString(localDate)) {
      return { isValid: false };
    }

    const [yearStr, monthStr, dayStr] = localDate.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const day = parseInt(dayStr, 10);

    // Special handling for February 29th
    if (month === 2 && day === 29) {
      if (!isLeapYear(new Date(year, 0, 1))) {
        // February 29th in a non-leap year
        return {
          isValid: false,
          correctedDate: `${year}-02-28`,
          warning: `February 29, ${year} does not exist (not a leap year). Suggested correction: February 28, ${year}`
        };
      }
    }

    // Check for invalid dates in other months
    const daysInMonth = this.getDaysInMonth(year, month);
    if (day > daysInMonth) {
      const correctedDay = Math.min(day, daysInMonth);
      return {
        isValid: false,
        correctedDate: `${year}-${monthStr}-${correctedDay.toString().padStart(2, '0')}`,
        warning: `Day ${day} is invalid for ${year}-${monthStr}. Suggested correction: day ${correctedDay}`
      };
    }

    return { isValid: true };
  }

  /**
   * Handle year boundary transitions (December 31 -> January 1)
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns Information about potential year boundary issues
   */
  checkYearBoundary(localDate: string, timezone: string): {
    isYearBoundary: boolean;
    utcDate?: Date;
    utcYear?: number;
    localYear?: number;
    warning?: string;
  } {
    if (!this.isValidDateString(localDate) || !this.isValidTimezone(timezone)) {
      return { isYearBoundary: false };
    }

    const [yearStr, monthStr, dayStr] = localDate.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const day = parseInt(dayStr, 10);

    // Check if it's near year boundary
    const isNearYearEnd = (month === 12 && day >= 30);
    const isNearYearStart = (month === 1 && day <= 2);

    if (!isNearYearEnd && !isNearYearStart) {
      return { isYearBoundary: false };
    }

    try {
      const utcDate = this.localDateToUTC(localDate, timezone);
      const utcYear = utcDate.getUTCFullYear();

      if (utcYear !== year) {
        return {
          isYearBoundary: true,
          utcDate,
          utcYear,
          localYear: year,
          warning: `Date ${localDate} in timezone ${timezone} converts to year ${utcYear} in UTC`
        };
      }

      return { isYearBoundary: true, utcDate, utcYear, localYear: year };
    } catch (error) {
      return {
        isYearBoundary: true,
        warning: `Error checking year boundary for ${localDate}: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Enhanced local date to UTC conversion with DST and edge case handling
   * 
   * @param localDate - Date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns UTC Date object with DST handling
   */
  safeLocalDateToUTCWithDST(localDate: string, timezone: string): Date {
    // First, validate leap year and date components
    const leapYearCheck = this.validateAndCorrectLeapYear(localDate);
    if (!leapYearCheck.isValid) {
      if (leapYearCheck.correctedDate) {
        console.warn(`Date corrected: ${localDate} -> ${leapYearCheck.correctedDate}. ${leapYearCheck.warning}`);
        localDate = leapYearCheck.correctedDate;
      } else {
        throw new TimezoneError(
          `Invalid date: ${localDate}`,
          'INVALID_DATE'
        );
      }
    }

    // Check if this might be a DST transition date
    if (this.isDSTTransitionDate(localDate, timezone)) {
      console.warn(`Potential DST transition detected for ${localDate} in ${timezone}`);
      return this.handleDSTTransition(localDate, timezone);
    }

    // Check for year boundary issues
    const yearBoundaryCheck = this.checkYearBoundary(localDate, timezone);
    if (yearBoundaryCheck.isYearBoundary && yearBoundaryCheck.warning) {
      console.warn(yearBoundaryCheck.warning);
    }

    // Use standard conversion
    return this.localDateToUTC(localDate, timezone);
  }

  /**
   * Validate date range with comprehensive edge case checking
   * 
   * @param startDate - Start date in YYYY-MM-DD format
   * @param endDate - End date in YYYY-MM-DD format
   * @param timezone - IANA timezone string
   * @returns Validation result with detailed information
   */
  validateDateRangeWithEdgeCases(startDate: string, endDate: string, timezone: string): {
    isValid: boolean;
    errors: string[];
    warnings: string[];
    correctedStartDate?: string;
    correctedEndDate?: string;
  } {
    const errors: string[] = [];
    const warnings: string[] = [];
    let correctedStartDate = startDate;
    let correctedEndDate = endDate;

    // Validate individual dates
    const startLeapCheck = this.validateAndCorrectLeapYear(startDate);
    if (!startLeapCheck.isValid) {
      if (startLeapCheck.correctedDate) {
        correctedStartDate = startLeapCheck.correctedDate;
        warnings.push(`Start date corrected: ${startDate} -> ${correctedStartDate}`);
      } else {
        errors.push(`Invalid start date: ${startDate}`);
      }
    }

    const endLeapCheck = this.validateAndCorrectLeapYear(endDate);
    if (!endLeapCheck.isValid) {
      if (endLeapCheck.correctedDate) {
        correctedEndDate = endLeapCheck.correctedDate;
        warnings.push(`End date corrected: ${endDate} -> ${correctedEndDate}`);
      } else {
        errors.push(`Invalid end date: ${endDate}`);
      }
    }

    // If we have errors, return early
    if (errors.length > 0) {
      return { isValid: false, errors, warnings };
    }

    // Check date range logic
    if (correctedStartDate > correctedEndDate) {
      errors.push(`Start date (${correctedStartDate}) must be before or equal to end date (${correctedEndDate})`);
    }

    // Check for DST issues
    if (this.isDSTTransitionDate(correctedStartDate, timezone)) {
      warnings.push(`Start date ${correctedStartDate} may have DST transition issues in ${timezone}`);
    }
    if (this.isDSTTransitionDate(correctedEndDate, timezone)) {
      warnings.push(`End date ${correctedEndDate} may have DST transition issues in ${timezone}`);
    }

    // Check for year boundary issues
    const startYearCheck = this.checkYearBoundary(correctedStartDate, timezone);
    if (startYearCheck.warning) {
      warnings.push(`Start date: ${startYearCheck.warning}`);
    }

    const endYearCheck = this.checkYearBoundary(correctedEndDate, timezone);
    if (endYearCheck.warning) {
      warnings.push(`End date: ${endYearCheck.warning}`);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      correctedStartDate: correctedStartDate !== startDate ? correctedStartDate : undefined,
      correctedEndDate: correctedEndDate !== endDate ? correctedEndDate : undefined
    };
  }
}

// Export a singleton instance for use throughout the application
export const timezoneConverter = new TimezoneConverter();