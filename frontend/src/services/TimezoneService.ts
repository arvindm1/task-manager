/**
 * TimezoneService - Handles browser timezone detection and date formatting
 * 
 * This service provides timezone detection using browser APIs and date formatting
 * utilities that work with the timezone-aware backend API.
 */

/**
 * Custom error class for timezone-related errors in the frontend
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
 * Interface for timezone detection result
 */
interface TimezoneDetectionResult {
  timezone: string;
  isDetected: boolean;
  fallbackUsed: boolean;
  error?: string;
}

export class TimezoneService {
  private static instance: TimezoneService | null = null
  private cachedTimezone: string | null = null
  private detectionAttempts: number = 0
  private maxDetectionAttempts: number = 3
  private lastDetectionError: string | null = null

  /**
   * Get singleton instance of TimezoneService
   */
  static getInstance(): TimezoneService {
    if (!TimezoneService.instance) {
      TimezoneService.instance = new TimezoneService()
    }
    return TimezoneService.instance
  }

  /**
   * Detect and return the user's timezone using browser APIs
   * Falls back to UTC if detection fails
   * 
   * @param forceRefresh - Force a new detection attempt even if cached
   * @returns IANA timezone string (e.g., "America/New_York")
   */
  getUserTimezone(forceRefresh: boolean = false): string {
    // Return cached timezone if available and not forcing refresh
    if (this.cachedTimezone && !forceRefresh) {
      return this.cachedTimezone
    }

    // Check if we've exceeded max attempts
    if (this.detectionAttempts >= this.maxDetectionAttempts && !forceRefresh) {
      console.warn(`Timezone detection failed after ${this.maxDetectionAttempts} attempts, using UTC`)
      this.cachedTimezone = 'UTC'
      return 'UTC'
    }

    this.detectionAttempts++

    try {
      // Primary method: Use Intl.DateTimeFormat to detect timezone
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      
      // Validate that we got a proper IANA timezone string
      if (timezone && this.isValidTimezone(timezone)) {
        this.cachedTimezone = timezone
        this.lastDetectionError = null
        console.log(`Timezone detected: ${timezone}`)
        return timezone
      } else {
        throw new TimezoneError(
          `Invalid timezone detected: ${timezone}`,
          'INVALID_DETECTED_TIMEZONE'
        )
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      this.lastDetectionError = errorMessage
      console.warn('Primary timezone detection failed:', errorMessage)
      
      // Try fallback methods
      const fallbackTimezone = this.tryFallbackDetection()
      if (fallbackTimezone) {
        this.cachedTimezone = fallbackTimezone
        return fallbackTimezone
      }
    }

    // Final fallback to UTC
    console.warn('All timezone detection methods failed, falling back to UTC')
    this.cachedTimezone = 'UTC'
    return 'UTC'
  }

  /**
   * Get detailed timezone detection information
   * 
   * @returns Object with detection details
   */
  getTimezoneDetectionInfo(): TimezoneDetectionResult {
    const timezone = this.getUserTimezone()
    
    return {
      timezone,
      isDetected: timezone !== 'UTC' || this.lastDetectionError === null,
      fallbackUsed: timezone === 'UTC' && this.lastDetectionError !== null,
      error: this.lastDetectionError || undefined
    }
  }

  /**
   * Try alternative methods for timezone detection
   * 
   * @returns Detected timezone or null if all methods fail
   */
  private tryFallbackDetection(): string | null {
    try {
      // Method 1: Try using Date.getTimezoneOffset() to guess timezone
      const offset = new Date().getTimezoneOffset()
      const fallbackTimezone = this.guessTimezoneFromOffset(offset)
      
      if (fallbackTimezone && this.isValidTimezone(fallbackTimezone)) {
        console.log(`Fallback timezone detection successful: ${fallbackTimezone}`)
        return fallbackTimezone
      }
    } catch (error) {
      console.warn('Fallback timezone detection method 1 failed:', error)
    }

    try {
      // Method 2: Try to use navigator.language to guess region
      if (typeof navigator !== 'undefined' && navigator.language) {
        const regionTimezone = this.guessTimezoneFromLanguage(navigator.language)
        
        if (regionTimezone && this.isValidTimezone(regionTimezone)) {
          console.log(`Language-based timezone detection: ${regionTimezone}`)
          return regionTimezone
        }
      }
    } catch (error) {
      console.warn('Fallback timezone detection method 2 failed:', error)
    }

    return null
  }

  /**
   * Guess timezone from UTC offset (limited accuracy)
   * 
   * @param offsetMinutes - UTC offset in minutes
   * @returns Likely timezone or null
   */
  private guessTimezoneFromOffset(offsetMinutes: number): string | null {
    // Common timezone mappings based on offset
    // Note: This is not accurate for DST and multiple timezones with same offset
    // We prioritize major US timezones for common offsets
    const offsetMap: { [key: string]: string } = {
      '0': 'UTC',
      '-300': 'America/New_York', // EST (UTC-5) - also covers CDT
      '-240': 'America/New_York', // EDT (UTC-4)
      '-360': 'America/Chicago',   // CST (UTC-6) - also covers MDT
      '-420': 'America/Denver',    // MST (UTC-7) - also covers PDT
      '-480': 'America/Los_Angeles', // PST (UTC-8)
      '60': 'Europe/London',       // BST (UTC+1) - also covers CET
      '120': 'Europe/Berlin',      // CEST (UTC+2)
      '480': 'Asia/Shanghai',      // CST (UTC+8)
      '540': 'Asia/Tokyo',         // JST (UTC+9)
    }

    return offsetMap[offsetMinutes.toString()] || null
  }

  /**
   * Guess timezone from browser language
   * 
   * @param language - Browser language (e.g., "en-US")
   * @returns Likely timezone or null
   */
  private guessTimezoneFromLanguage(language: string): string | null {
    // Basic mapping of language codes to likely timezones
    const languageMap: Record<string, string> = {
      'en-US': 'America/New_York',
      'en-GB': 'Europe/London',
      'en-CA': 'America/Toronto',
      'en-AU': 'Australia/Sydney',
      'fr-FR': 'Europe/Paris',
      'de-DE': 'Europe/Berlin',
      'es-ES': 'Europe/Madrid',
      'it-IT': 'Europe/Rome',
      'ja-JP': 'Asia/Tokyo',
      'ko-KR': 'Asia/Seoul',
      'zh-CN': 'Asia/Shanghai',
      'pt-BR': 'America/Sao_Paulo',
      'ru-RU': 'Europe/Moscow',
    }

    return languageMap[language] || languageMap[language.split('-')[0]] || null
  }

  /**
   * Format a UTC date string for display in the user's timezone
   * 
   * @param utcDate - UTC date string (ISO format)
   * @param timezone - Target timezone (defaults to user's timezone)
   * @returns Formatted date string for display
   */
  formatDateForDisplay(utcDate: string, timezone?: string): string {
    if (!utcDate) return ''
    
    const targetTimezone = timezone || this.getUserTimezone()
    
    try {
      const date = new Date(utcDate)
      
      // Validate the date
      if (isNaN(date.getTime())) {
        throw new TimezoneError(
          `Invalid date string: ${utcDate}`,
          'INVALID_DATE_STRING'
        )
      }
      
      // Use Intl.DateTimeFormat for locale-aware formatting
      return new Intl.DateTimeFormat('en-US', {
        timeZone: targetTimezone,
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }).format(date)
    } catch (error) {
      console.error('Failed to format date for display:', error)
      
      // Try fallback formatting
      try {
        const date = new Date(utcDate)
        if (!isNaN(date.getTime())) {
          // Simple fallback without timezone
          return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })
        }
      } catch (fallbackError) {
        console.error('Fallback date formatting also failed:', fallbackError)
      }
      
      // Final fallback - return the original string
      return utcDate
    }
  }

  /**
   * Format a UTC date string for use in date picker (YYYY-MM-DD format)
   * 
   * @param utcDate - UTC date string (ISO format)
   * @param timezone - Target timezone (defaults to user's timezone)
   * @returns Date string in YYYY-MM-DD format
   */
  formatDateForPicker(utcDate: string, timezone?: string): string {
    if (!utcDate) return ''
    
    const targetTimezone = timezone || this.getUserTimezone()
    
    try {
      const date = new Date(utcDate)
      
      // Validate the date
      if (isNaN(date.getTime())) {
        throw new TimezoneError(
          `Invalid date string: ${utcDate}`,
          'INVALID_DATE_STRING'
        )
      }
      
      // Get the date components in the target timezone
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: targetTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      })
      
      // Format as YYYY-MM-DD
      return formatter.format(date)
    } catch (error) {
      console.error('Failed to format date for picker:', error)
      
      // Fallback: try to extract date part from ISO string
      try {
        const date = new Date(utcDate)
        if (!isNaN(date.getTime())) {
          return date.toISOString().split('T')[0]
        }
      } catch (fallbackError) {
        console.error('Fallback date formatting for picker failed:', fallbackError)
      }
      
      // Final fallback - return empty string
      return ''
    }
  }

  /**
   * Convert a local date (YYYY-MM-DD) to a Date object representing
   * the start of that day in the user's timezone
   * 
   * @param localDate - Date string in YYYY-MM-DD format
   * @returns Date object representing start of day
   */
  localDateToDate(localDate: string): Date | null {
    if (!localDate) return null
    
    try {
      // Parse the date components
      const [year, month, day] = localDate.split('-').map(Number)
      
      if (!year || !month || !day) {
        throw new Error('Invalid date format')
      }
      
      // Create the date at noon to avoid DST issues
      const dateAtNoon = new Date(year, month - 1, day, 12, 0, 0)
      
      return dateAtNoon
    } catch (error) {
      console.error('Failed to convert local date to Date object:', error)
      return null
    }
  }

  /**
   * Validate if a string is a valid IANA timezone
   * 
   * @param timezone - Timezone string to validate
   * @returns True if valid IANA timezone
   */
  private isValidTimezone(timezone: string): boolean {
    try {
      // Try to create a DateTimeFormat with the timezone
      // This will throw if the timezone is invalid
      new Intl.DateTimeFormat('en', { timeZone: timezone })
      return true
    } catch {
      return false
    }
  }

  /**
   * Clear cached timezone (useful for testing or when timezone changes)
   */
  clearCache(): void {
    this.cachedTimezone = null
    this.detectionAttempts = 0
    this.lastDetectionError = null
  }

  /**
   * Retry timezone detection with exponential backoff
   * 
   * @param maxRetries - Maximum number of retry attempts
   * @returns Promise that resolves to detected timezone
   */
  async retryTimezoneDetection(maxRetries: number = 3): Promise<string> {
    let attempt = 0
    let delay = 1000 // Start with 1 second delay

    while (attempt < maxRetries) {
      try {
        // Clear cache to force fresh detection
        this.clearCache()
        
        const timezone = this.getUserTimezone(true)
        
        // If we got something other than UTC or if we successfully detected UTC
        if (timezone !== 'UTC' || this.lastDetectionError === null) {
          return timezone
        }
        
        throw new TimezoneError(
          'Timezone detection returned UTC with errors',
          'DETECTION_UNCERTAIN'
        )
      } catch (error) {
        attempt++
        
        if (attempt >= maxRetries) {
          console.error(`Timezone detection failed after ${maxRetries} attempts`)
          throw error
        }
        
        console.warn(`Timezone detection attempt ${attempt} failed, retrying in ${delay}ms`)
        
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, delay))
        
        // Exponential backoff
        delay *= 2
      }
    }
    
    // This should never be reached, but TypeScript requires it
    return 'UTC'
  }

  /**
   * Check if timezone detection is working properly
   * 
   * @returns Object with health check results
   */
  checkTimezoneHealth(): {
    isHealthy: boolean;
    timezone: string;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = []
    const recommendations: string[] = []
    
    const detectionInfo = this.getTimezoneDetectionInfo()
    
    if (detectionInfo.fallbackUsed) {
      issues.push('Timezone detection failed, using UTC fallback')
      recommendations.push('Check browser compatibility and permissions')
    }
    
    if (detectionInfo.error) {
      issues.push(`Detection error: ${detectionInfo.error}`)
    }
    
    if (this.detectionAttempts >= this.maxDetectionAttempts) {
      issues.push('Maximum detection attempts exceeded')
      recommendations.push('Consider refreshing the page or updating browser')
    }
    
    // Test if Intl API is available
    if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) {
      issues.push('Intl API not available')
      recommendations.push('Browser may be outdated or have limited internationalization support')
    }
    
    return {
      isHealthy: issues.length === 0,
      timezone: detectionInfo.timezone,
      issues,
      recommendations
    }
  }

  /**
   * Get user-friendly error message for timezone issues
   * 
   * @param error - Error object or string
   * @returns User-friendly error message
   */
  getTimezoneErrorMessage(error: unknown): string {
    if (error instanceof TimezoneError) {
      switch (error.code) {
        case 'INVALID_DETECTED_TIMEZONE':
          return 'Unable to detect your timezone. Using UTC as default.'
        case 'INVALID_DATE_STRING':
          return 'Invalid date format received. Please try again.'
        case 'DETECTION_UNCERTAIN':
          return 'Timezone detection is uncertain. Dates may not display correctly.'
        default:
          return 'Timezone error occurred. Some dates may not display correctly.'
      }
    }
    
    if (error instanceof Error) {
      return `Timezone error: ${error.message}`
    }
    
    return 'Unknown timezone error occurred'
  }

  /**
   * Show user notification for timezone-related issues
   * This method can be extended to integrate with your notification system
   * 
   * @param message - Message to display
   * @param type - Type of notification
   */
  showTimezoneNotification(
    message: string, 
    type: 'info' | 'warning' | 'error' = 'warning'
  ): void {
    // Basic console logging - replace with your notification system
    switch (type) {
      case 'error':
        console.error('Timezone Error:', message)
        break
      case 'warning':
        console.warn('Timezone Warning:', message)
        break
      case 'info':
      default:
        console.info('Timezone Info:', message)
        break
    }
    
    // You can extend this to show toast notifications, etc.
    // Example: this.notificationService.show(message, type)
  }

  /**
   * Get current date in YYYY-MM-DD format in user's timezone
   * 
   * @param timezone - Target timezone (defaults to user's timezone)
   * @returns Current date in YYYY-MM-DD format
   */
  getCurrentDate(timezone?: string): string {
    const targetTimezone = timezone || this.getUserTimezone()
    
    try {
      const now = new Date()
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: targetTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      })
      
      return formatter.format(now)
    } catch (error) {
      console.error('Failed to get current date:', error)
      
      // Fallback to local date without timezone
      try {
        return new Date().toISOString().split('T')[0]
      } catch (fallbackError) {
        console.error('Fallback current date also failed:', fallbackError)
        // Return a reasonable default
        return new Date().getFullYear() + '-01-01'
      }
    }
  }

  /**
   * Format a timestamp (createdAt, updatedAt) for display in user's timezone
   * 
   * @param timestamp - ISO timestamp string
   * @param timezone - Target timezone (defaults to user's timezone)
   * @returns Formatted timestamp string
   */
  formatTimestampForDisplay(timestamp: string, timezone?: string): string {
    if (!timestamp) return ''
    
    const targetTimezone = timezone || this.getUserTimezone()
    
    try {
      const date = new Date(timestamp)
      
      // Validate the date
      if (isNaN(date.getTime())) {
        throw new TimezoneError(
          `Invalid timestamp: ${timestamp}`,
          'INVALID_TIMESTAMP'
        )
      }
      
      return new Intl.DateTimeFormat('en-US', {
        timeZone: targetTimezone,
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(date)
    } catch (error) {
      console.error('Failed to format timestamp for display:', error)
      
      // Fallback formatting
      try {
        const date = new Date(timestamp)
        if (!isNaN(date.getTime())) {
          return date.toLocaleString('en-US')
        }
      } catch (fallbackError) {
        console.error('Fallback timestamp formatting failed:', fallbackError)
      }
      
      // Final fallback
      return timestamp
    }
  }
}

// Export singleton instance for convenience
export const timezoneService = TimezoneService.getInstance()
export default timezoneService