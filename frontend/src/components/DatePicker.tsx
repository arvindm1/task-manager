import React from 'react'

interface DatePickerProps {
  value?: string // YYYY-MM-DD format
  onChange: (date: string) => void
  label?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  min?: string
  max?: string
  error?: string
  className?: string
  id?: string
}

const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  label,
  placeholder = 'Select date',
  required = false,
  disabled = false,
  min,
  max,
  error,
  className = '',
  id
}) => {
  /**
   * Format date for input - now handles string dates directly
   * Expects and returns YYYY-MM-DD format consistently
   */
  const formatDateForInput = (date: string | undefined): string => {
    if (!date) return ''
    
    // If it's already in YYYY-MM-DD format, return as-is
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return date
    }
    
    // If it's an ISO string or other format, try to extract the date part
    try {
      const dateObj = new Date(date)
      if (isNaN(dateObj.getTime())) {
        return ''
      }
      
      // Extract YYYY-MM-DD from ISO string
      const isoString = dateObj.toISOString()
      return isoString.split('T')[0]
    } catch {
      return ''
    }
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const dateValue = event.target.value // This is already in YYYY-MM-DD format
    onChange(dateValue)
  }

  const inputId = id || `date-picker-${Math.random().toString(36).substr(2, 9)}`

  return (
    <div className={className}>
      {label && (
        <label 
          htmlFor={inputId}
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      
      <input
        id={inputId}
        type="date"
        value={formatDateForInput(value)}
        onChange={handleChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        className={`
          input-field
          ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : ''}
          ${disabled ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''}
        `}
        aria-describedby={error ? `${inputId}-error` : undefined}
        aria-invalid={error ? 'true' : 'false'}
      />
      
      {error && (
        <p 
          id={`${inputId}-error`}
          className="mt-1 text-sm text-red-600"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  )
}

export default DatePicker