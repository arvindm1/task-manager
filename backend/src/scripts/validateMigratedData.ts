#!/usr/bin/env ts-node

/**
 * Data Validation Script for Post-Migration Verification
 * 
 * This script validates that migrated data is accurate and meets expectations.
 * It provides comprehensive validation across different scenarios.
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { PrismaClient } from '@prisma/client';
import { format, isValid, differenceInDays, isAfter, isBefore } from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';

const prisma = new PrismaClient();

interface ValidationResult {
  totalTasks: number;
  validationsPassed: number;
  validationsFailed: number;
  criticalIssues: number;
  warnings: number;
  details: {
    dateValidation: ValidationDetail;
    rangeValidation: ValidationDetail;
    consistencyValidation: ValidationDetail;
    timezoneValidation: ValidationDetail;
  };
  issues: Array<{
    taskId: string;
    severity: 'critical' | 'warning' | 'info';
    category: string;
    description: string;
  }>;
}

interface ValidationDetail {
  passed: number;
  failed: number;
  issues: string[];
}

class DataValidator {
  private result: ValidationResult;

  constructor() {
    this.result = {
      totalTasks: 0,
      validationsPassed: 0,
      validationsFailed: 0,
      criticalIssues: 0,
      warnings: 0,
      details: {
        dateValidation: { passed: 0, failed: 0, issues: [] },
        rangeValidation: { passed: 0, failed: 0, issues: [] },
        consistencyValidation: { passed: 0, failed: 0, issues: [] },
        timezoneValidation: { passed: 0, failed: 0, issues: [] },
      },
      issues: [],
    };
  }

  async validate(): Promise<ValidationResult> {
    console.log('🔍 Starting post-migration data validation...');

    try {
      const tasks = await prisma.task.findMany({
        select: {
          id: true,
          description: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      this.result.totalTasks = tasks.length;
      console.log(`📊 Validating ${tasks.length} tasks...`);

      for (const task of tasks) {
        await this.validateTask(task);
      }

      // Generate summary
      this.generateSummary();
      
      return this.result;

    } catch (error) {
      console.error('❌ Validation failed:', error);
      throw error;
    } finally {
      await prisma.$disconnect();
    }
  }

  private async validateTask(task: any): Promise<void> {
    // 1. Date Format Validation
    this.validateDateFormats(task);
    
    // 2. Date Range Validation
    this.validateDateRanges(task);
    
    // 3. Consistency Validation
    this.validateConsistency(task);
    
    // 4. Timezone-specific Validation
    this.validateTimezoneHandling(task);
  }

  private validateDateFormats(task: any): void {
    let passed = true;

    // Validate start date
    if (task.startDate) {
      if (!isValid(task.startDate)) {
        this.addIssue(task.id, 'critical', 'dateValidation', 
          `Invalid start date format: ${task.startDate}`);
        this.result.details.dateValidation.issues.push(`Task ${task.id}: Invalid start date`);
        passed = false;
      }
    }

    // Validate end date
    if (task.endDate) {
      if (!isValid(task.endDate)) {
        this.addIssue(task.id, 'critical', 'dateValidation', 
          `Invalid end date format: ${task.endDate}`);
        this.result.details.dateValidation.issues.push(`Task ${task.id}: Invalid end date`);
        passed = false;
      }
    }

    // Check for reasonable date values (not too far in past/future)
    if (task.startDate && isValid(task.startDate)) {
      const startYear = task.startDate.getFullYear();
      if (startYear < 2020 || startYear > 2030) {
        this.addIssue(task.id, 'warning', 'dateValidation', 
          `Start date year seems unreasonable: ${startYear}`);
        passed = false;
      }
    }

    if (passed) {
      this.result.details.dateValidation.passed++;
    } else {
      this.result.details.dateValidation.failed++;
    }
  }

  private validateDateRanges(task: any): void {
    let passed = true;

    if (task.startDate && task.endDate && isValid(task.startDate) && isValid(task.endDate)) {
      // End date should not be before start date
      if (isBefore(task.endDate, task.startDate)) {
        this.addIssue(task.id, 'critical', 'rangeValidation', 
          `End date (${format(task.endDate, 'yyyy-MM-dd')}) is before start date (${format(task.startDate, 'yyyy-MM-dd')})`);
        this.result.details.rangeValidation.issues.push(`Task ${task.id}: Invalid date range`);
        passed = false;
      }

      // Check for extremely long task durations (might indicate data issues)
      const daysDifference = differenceInDays(task.endDate, task.startDate);
      if (daysDifference > 365) {
        this.addIssue(task.id, 'warning', 'rangeValidation', 
          `Task duration is very long: ${daysDifference} days`);
      }
    }

    if (passed) {
      this.result.details.rangeValidation.passed++;
    } else {
      this.result.details.rangeValidation.failed++;
    }
  }

  private validateConsistency(task: any): void {
    let passed = true;

    // Check consistency between creation date and start date
    if (task.startDate && task.createdAt && isValid(task.startDate)) {
      const createdDate = new Date(task.createdAt);
      const startDate = new Date(task.startDate);
      
      // Start date should generally not be more than a few days before creation
      // (unless it's a historical task)
      const daysDifference = differenceInDays(createdDate, startDate);
      if (daysDifference > 30) {
        this.addIssue(task.id, 'info', 'consistencyValidation', 
          `Start date is ${daysDifference} days before creation date (might be intentional)`);
      }

      // Check for the specific timezone shift pattern we were trying to fix
      if (daysDifference >= 0.9 && daysDifference <= 1.1) {
        this.addIssue(task.id, 'warning', 'consistencyValidation', 
          `Start date is ~1 day before creation - potential timezone issue not fully resolved`);
        passed = false;
      }
    }

    // Check for updated date consistency
    if (task.updatedAt && task.createdAt) {
      const updatedDate = new Date(task.updatedAt);
      const createdDate = new Date(task.createdAt);
      
      if (isBefore(updatedDate, createdDate)) {
        this.addIssue(task.id, 'critical', 'consistencyValidation', 
          `Updated date is before created date`);
        passed = false;
      }
    }

    if (passed) {
      this.result.details.consistencyValidation.passed++;
    } else {
      this.result.details.consistencyValidation.failed++;
    }
  }

  private validateTimezoneHandling(task: any): void {
    let passed = true;

    // Since we're now using DATE type (not TIMESTAMP), validate that dates
    // are stored as date-only values without time components
    if (task.startDate && isValid(task.startDate)) {
      const startDate = new Date(task.startDate);
      
      // Check if the time component is at midnight (expected for DATE type)
      if (startDate.getHours() !== 0 || startDate.getMinutes() !== 0 || 
          startDate.getSeconds() !== 0 || startDate.getMilliseconds() !== 0) {
        this.addIssue(task.id, 'warning', 'timezoneValidation', 
          `Start date has time component: ${startDate.toISOString()}`);
      }
    }

    if (task.endDate && isValid(task.endDate)) {
      const endDate = new Date(task.endDate);
      
      // Check if the time component is at midnight (expected for DATE type)
      if (endDate.getHours() !== 0 || endDate.getMinutes() !== 0 || 
          endDate.getSeconds() !== 0 || endDate.getMilliseconds() !== 0) {
        this.addIssue(task.id, 'warning', 'timezoneValidation', 
          `End date has time component: ${endDate.toISOString()}`);
      }
    }

    // Validate that dates make sense in common timezones
    if (task.startDate && isValid(task.startDate)) {
      const testTimezones = ['UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
      
      for (const timezone of testTimezones) {
        try {
          // Test conversion to ensure date remains consistent
          const utcDate = fromZonedTime(task.startDate, timezone);
          const backToLocal = toZonedTime(utcDate, timezone);
          
          // The date part should remain the same
          if (format(task.startDate, 'yyyy-MM-dd') !== format(backToLocal, 'yyyy-MM-dd')) {
            this.addIssue(task.id, 'warning', 'timezoneValidation', 
              `Date inconsistency in ${timezone}: ${format(task.startDate, 'yyyy-MM-dd')} vs ${format(backToLocal, 'yyyy-MM-dd')}`);
            passed = false;
            break;
          }
        } catch (error) {
          // Timezone conversion error
          this.addIssue(task.id, 'warning', 'timezoneValidation', 
            `Timezone conversion error for ${timezone}: ${error}`);
          passed = false;
        }
      }
    }

    if (passed) {
      this.result.details.timezoneValidation.passed++;
    } else {
      this.result.details.timezoneValidation.failed++;
    }
  }

  private addIssue(taskId: string, severity: 'critical' | 'warning' | 'info', 
                   category: string, description: string): void {
    this.result.issues.push({
      taskId,
      severity,
      category,
      description,
    });

    if (severity === 'critical') {
      this.result.criticalIssues++;
    } else if (severity === 'warning') {
      this.result.warnings++;
    }
  }

  private generateSummary(): void {
    // Calculate totals
    Object.values(this.result.details).forEach(detail => {
      this.result.validationsPassed += detail.passed;
      this.result.validationsFailed += detail.failed;
    });

    // Log summary
    console.log('\n📋 Validation Summary:');
    console.log(`Total tasks validated: ${this.result.totalTasks}`);
    console.log(`Validations passed: ${this.result.validationsPassed}`);
    console.log(`Validations failed: ${this.result.validationsFailed}`);
    console.log(`Critical issues: ${this.result.criticalIssues}`);
    console.log(`Warnings: ${this.result.warnings}`);

    console.log('\n📊 Detailed Results:');
    console.log(`Date format validation: ${this.result.details.dateValidation.passed} passed, ${this.result.details.dateValidation.failed} failed`);
    console.log(`Date range validation: ${this.result.details.rangeValidation.passed} passed, ${this.result.details.rangeValidation.failed} failed`);
    console.log(`Consistency validation: ${this.result.details.consistencyValidation.passed} passed, ${this.result.details.consistencyValidation.failed} failed`);
    console.log(`Timezone validation: ${this.result.details.timezoneValidation.passed} passed, ${this.result.details.timezoneValidation.failed} failed`);

    // Show critical issues
    if (this.result.criticalIssues > 0) {
      console.log('\n❌ Critical Issues:');
      this.result.issues
        .filter(issue => issue.severity === 'critical')
        .slice(0, 10)
        .forEach(issue => {
          console.log(`  - Task ${issue.taskId} (${issue.category}): ${issue.description}`);
        });
    }

    // Show warnings
    if (this.result.warnings > 0) {
      console.log('\n⚠️  Warnings:');
      this.result.issues
        .filter(issue => issue.severity === 'warning')
        .slice(0, 5)
        .forEach(issue => {
          console.log(`  - Task ${issue.taskId} (${issue.category}): ${issue.description}`);
        });
    }

    // Overall assessment
    if (this.result.criticalIssues === 0) {
      console.log('\n✅ Validation passed - no critical issues found');
    } else {
      console.log('\n❌ Validation failed - critical issues need attention');
    }
  }
}

// Export for use in other scripts
export { DataValidator, ValidationResult };

// Run validation if called directly
if (require.main === module) {
  const validator = new DataValidator();
  
  validator.validate()
    .then((result) => {
      // Write detailed report to file
      const fs = require('fs');
      const path = require('path');
      
      const reportPath = path.join(__dirname, '../../reports');
      if (!fs.existsSync(reportPath)) {
        fs.mkdirSync(reportPath, { recursive: true });
      }
      
      const reportFile = path.join(reportPath, `validation-report-${new Date().toISOString().split('T')[0]}.json`);
      fs.writeFileSync(reportFile, JSON.stringify(result, null, 2));
      
      console.log(`\n📄 Detailed validation report saved to: ${reportFile}`);
      
      // Exit with appropriate code
      process.exit(result.criticalIssues > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error('❌ Validation failed:', error);
      process.exit(1);
    });
}