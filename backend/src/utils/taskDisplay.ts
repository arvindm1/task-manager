import { Task } from '@prisma/client';

export interface TaskDisplayData {
  id: string;
  description: string;
  startDate: string;
  endDate?: string;
  progress: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Formats a task for display, ensuring all required fields are present
 * @param task - The task from the database
 * @returns Formatted task display data
 */
export function formatTaskForDisplay(task: Task): TaskDisplayData {
  return {
    id: task.id,
    description: task.description,
    startDate: task.startDate.toISOString(),
    endDate: task.endDate?.toISOString(),
    progress: task.progress,
    status: task.status,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

/**
 * Validates that a task display contains all required information
 * @param displayData - The formatted task display data
 * @returns true if all required fields are present and valid
 */
export function validateTaskDisplay(displayData: TaskDisplayData): boolean {
  // Check that all required fields are present and not empty
  if (!displayData.id || typeof displayData.id !== 'string') return false;
  if (!displayData.description || typeof displayData.description !== 'string') return false;
  if (!displayData.startDate || typeof displayData.startDate !== 'string') return false;
  if (typeof displayData.progress !== 'number' || displayData.progress < 0 || displayData.progress > 100) return false;
  if (!displayData.status || typeof displayData.status !== 'string') return false;
  if (!displayData.createdAt || typeof displayData.createdAt !== 'string') return false;
  if (!displayData.updatedAt || typeof displayData.updatedAt !== 'string') return false;

  // Validate date formats
  try {
    new Date(displayData.startDate);
    new Date(displayData.createdAt);
    new Date(displayData.updatedAt);
    if (displayData.endDate) {
      new Date(displayData.endDate);
    }
  } catch {
    return false;
  }

  // Validate status is one of the allowed values
  const validStatuses = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'];
  if (!validStatuses.includes(displayData.status)) return false;

  return true;
}