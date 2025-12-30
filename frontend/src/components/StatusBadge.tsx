import React from 'react'
import { TaskStatus } from '../types/task'
import { clsx } from 'clsx'

interface StatusBadgeProps {
  status: TaskStatus
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ 
  status, 
  size = 'md', 
  className = '' 
}) => {
  const getStatusStyles = (status: TaskStatus) => {
    switch (status) {
      case 'Not Started':
        return {
          bg: 'bg-gray-100',
          text: 'text-gray-800',
          border: 'border-gray-200'
        }
      case 'In Progress':
        return {
          bg: 'bg-blue-100',
          text: 'text-blue-800',
          border: 'border-blue-200'
        }
      case 'Completed':
        return {
          bg: 'bg-green-100',
          text: 'text-green-800',
          border: 'border-green-200'
        }
      case 'On Hold':
        return {
          bg: 'bg-yellow-100',
          text: 'text-yellow-800',
          border: 'border-yellow-200'
        }
      default:
        return {
          bg: 'bg-gray-100',
          text: 'text-gray-800',
          border: 'border-gray-200'
        }
    }
  }

  const sizeClasses = {
    sm: 'px-2 py-1 text-xs',
    md: 'px-2.5 py-1.5 text-sm',
    lg: 'px-3 py-2 text-base'
  }

  const styles = getStatusStyles(status)

  return (
    <span
      className={clsx(
        'inline-flex items-center font-medium rounded-full border',
        styles.bg,
        styles.text,
        styles.border,
        sizeClasses[size],
        className
      )}
    >
      {status}
    </span>
  )
}

export default StatusBadge