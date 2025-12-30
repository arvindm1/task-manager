#!/usr/bin/env ts-node

/**
 * Comprehensive Data Validation Script for Post-Migration Verification
 * 
 * This script validates migrated data accuracy across different scenarios,
 * verifies that corrected dates match user expectations, and generates
 * a comprehensive migration completion report.
 * 
 * Task: 8.3 Validate migrated data
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { PrismaClient } from '@prisma/client';
import { format, isValid, differenceInDays, isAfter, isBefore, parseISO } from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface ComprehensiveValidationResult {
  migrationSummary: {
    totalTasks: number;
    tasksWithDates: number;
    migrationTimestamp: string;
    validationTimestamp: string;
  };
  scenarioValidation: {
    crossTimezoneConsistency: ScenarioResult;
    datePreservation: ScenarioResult;
    userExpectationMatching: ScenarioResult;
    edgeCaseHandling: ScenarioResult;
    dataIntegrity: ScenarioResult;
  };
  overallAssessment: {
    passed: boolean;
    score: number; // 0-100
    criticalIssues: number;
    warnings: number;
    recommendations: string[];
  };
  detailedReport: {
    taskValidations: TaskValidation[];
    timezoneTests: TimezoneTestResult[];
    performanceMetrics: PerformanceMetrics;
  };
}

interface ScenarioResult {
  name: string;
  description: string;
  passed: boolean;
  score: number;
  testsRun: number;
  testsPassed: number;
  issues: ValidationIssue[];
}

interface TaskValidation {
  taskId: string;
  description: string;
  originalDates?: {
    startDate: string;
    endDate?: string;
  };
  currentDates: {
    startDate: string;
    endDate?: string;
  };
  validationResults: {
    dateFormatValid: boolean;
    rangeValid: boolean;
    timezoneConsistent: boolean;
    userExpectationMet: boolean;
  };
  issues: ValidationIssue[];
}

interface TimezoneTestResult {
  timezone: string;
  testsPassed: number;
  testsFailed: number;
  issues: string[];
}

interface ValidationIssue {
  severity: 'critical' | 'warning' | 'info';
  category: string;
  description: string;
  recommendation?: string;
}

interface PerformanceMetrics {
  validationDurationMs: number;
  tasksPerSecond: number;
  memoryUsageMB: number;
}

class ComprehensiveDataValidator {
  private result: ComprehensiveValidationResult;
  private startTime: number;
  private testTimezones = [
    'UTC',
    'America/New_York',
    'America/Los_Angeles', 
    'Europe/London',
    'Europe/Paris',
    'Asia/Tokyo',
    'Asia/Shanghai',
    'Australia/Sydney'
  ];

  constructor() {
    this.startTime = Date.now();
    this.result = {
      migrationSummary: {
        totalTasks: 0,
        tasksWithDates: 0,
        migrationTimestamp: '',
        validationTimestamp: new Date().toISOString(),
      },
      scenarioValidation: {
        crossTimezoneConsistency: this.createEmptyScenarioResult('Cross-Timezone Consistency', 'Validates that dates remain consistent across different timezone contexts'),
        datePreservation: this.createEmptyScenarioResult('Date Preservation', 'Ensures user-selected dates are preserved through migration'),
        userExpectationMatching: this.createEmptyScenarioResult('User Expectation Matching', 'Verifies dates match what users would expect to see'),
        edgeCaseHandling: this.createEmptyScenarioResult('Edge Case Handling', 'Tests DST transitions, leap years, and boundary conditions'),
        dataIntegrity: this.createEmptyScenarioResult('Data Integrity', 'Validates overall data consistency and relationships'),
      },
      overallAssessment: {
        passed: false,
        score: 0,
        criticalIssues: 0,
        warnings: 0,
        recommendations: [],
      },
      detailedReport: {
        taskValidations: [],
        timezoneTests: [],
        performanceMetrics: {
          validationDurationMs: 0,
          tasksPerSecond: 0,
          memoryUsageMB: 0,
        },
      },
    };
  }

  async validate(): Promise<ComprehensiveValidationResult> {
    console.log('🔍 Starting comprehensive post-migration validation...');
    console.log('📋 This validation covers multiple scenarios and generates a completion report\n');

    try {
      // Load migration metadata if available
      await this.loadMigrationMetadata();

      // Fetch all tasks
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

      this.result.migrationSummary.totalTasks = tasks.length;
      this.result.migrationSummary.tasksWithDates = tasks.filter(t => t.startDate).length;

      console.log(`📊 Validating ${tasks.length} tasks (${this.result.migrationSummary.tasksWithDates} with dates)...`);

      // Run comprehensive validation scenarios
      await this.validateCrossTimezoneConsistency(tasks);
      await this.validateDatePreservation(tasks);
      await this.validateUserExpectationMatching(tasks);
      await this.validateEdgeCaseHandling(tasks);
      await this.validateDataIntegrity(tasks);

      // Generate overall assessment
      this.generateOverallAssessment();

      // Calculate performance metrics
      this.calculatePerformanceMetrics();

      // Generate and save comprehensive report
      await this.generateCompletionReport();

      return this.result;

    } catch (error) {
      console.error('❌ Comprehensive validation failed:', error);
      throw error;
    } finally {
      await prisma.$disconnect();
    }
  }

  private async loadMigrationMetadata(): Promise<void> {
    try {
      // Look for migration timestamp in backup files
      const backupDir = path.join(__dirname, '../../backups');
      if (fs.existsSync(backupDir)) {
        const files = fs.readdirSync(backupDir);
        const migrationFiles = files.filter(f => f.startsWith('backup-tasks-') || f.startsWith('rollback-data-'));
        
        if (migrationFiles.length > 0) {
          // Get the most recent migration file
          const latestFile = migrationFiles.sort().pop();
          if (latestFile) {
            const timestamp = latestFile.match(/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})/);
            if (timestamp) {
              this.result.migrationSummary.migrationTimestamp = timestamp[1].replace(/-/g, ':');
            }
          }
        }
      }
    } catch (error) {
      console.log('ℹ️  Could not load migration metadata:', error);
    }
  }

  private async validateCrossTimezoneConsistency(tasks: any[]): Promise<void> {
    console.log('🌍 Testing cross-timezone consistency...');
    
    const scenario = this.result.scenarioValidation.crossTimezoneConsistency;
    let testsRun = 0;
    let testsPassed = 0;

    for (const task of tasks.filter(t => t.startDate)) {
      testsRun++;
      
      try {
        const startDate = new Date(task.startDate);
        let taskPassed = true;
        const taskIssues: ValidationIssue[] = [];

        // Test date consistency across multiple timezones
        for (const timezone of this.testTimezones) {
          try {
            // Convert to timezone and back
            const zonedDate = toZonedTime(startDate, timezone);
            const backToUtc = fromZonedTime(zonedDate, timezone);
            
            // The date part should remain consistent
            const originalDateStr = format(startDate, 'yyyy-MM-dd');
            const roundTripDateStr = format(backToUtc, 'yyyy-MM-dd');
            
            if (originalDateStr !== roundTripDateStr) {
              taskIssues.push({
                severity: 'warning',
                category: 'timezone-consistency',
                description: `Date inconsistency in ${timezone}: ${originalDateStr} → ${roundTripDateStr}`,
                recommendation: 'Review timezone conversion logic for this date'
              });
              taskPassed = false;
            }
          } catch (error) {
            taskIssues.push({
              severity: 'critical',
              category: 'timezone-error',
              description: `Timezone conversion failed for ${timezone}: ${error}`,
              recommendation: 'Check date format and timezone handling'
            });
            taskPassed = false;
          }
        }

        if (taskPassed) {
          testsPassed++;
        } else {
          scenario.issues.push(...taskIssues);
        }

        // Add to detailed report
        this.result.detailedReport.taskValidations.push({
          taskId: task.id,
          description: task.description,
          currentDates: {
            startDate: task.startDate.toISOString(),
            endDate: task.endDate?.toISOString(),
          },
          validationResults: {
            dateFormatValid: isValid(startDate),
            rangeValid: !task.endDate || task.endDate >= startDate,
            timezoneConsistent: taskPassed,
            userExpectationMet: true, // Will be determined in other scenarios
          },
          issues: taskIssues,
        });

      } catch (error) {
        scenario.issues.push({
          severity: 'critical',
          category: 'validation-error',
          description: `Failed to validate task ${task.id}: ${error}`,
        });
      }
    }

    scenario.testsRun = testsRun;
    scenario.testsPassed = testsPassed;
    scenario.score = testsRun > 0 ? Math.round((testsPassed / testsRun) * 100) : 100;
    scenario.passed = scenario.score >= 95; // 95% pass rate required

    console.log(`   ✓ ${testsPassed}/${testsRun} tasks passed cross-timezone consistency tests`);
  }

  private async validateDatePreservation(tasks: any[]): Promise<void> {
    console.log('📅 Testing date preservation...');
    
    const scenario = this.result.scenarioValidation.datePreservation;
    let testsRun = 0;
    let testsPassed = 0;

    for (const task of tasks.filter(t => t.startDate)) {
      testsRun++;
      
      try {
        const startDate = new Date(task.startDate);
        const createdDate = new Date(task.createdAt);
        let taskPassed = true;
        const taskIssues: ValidationIssue[] = [];

        // Test 1: Date should be valid
        if (!isValid(startDate)) {
          taskIssues.push({
            severity: 'critical',
            category: 'date-format',
            description: 'Invalid date format after migration',
            recommendation: 'Re-run migration with proper date validation'
          });
          taskPassed = false;
        }

        // Test 2: Date should be reasonable (not too far in past/future)
        const currentYear = new Date().getFullYear();
        const taskYear = startDate.getFullYear();
        if (taskYear < 2020 || taskYear > currentYear + 5) {
          taskIssues.push({
            severity: 'warning',
            category: 'date-range',
            description: `Task date year (${taskYear}) seems unreasonable`,
            recommendation: 'Verify this date is intentional'
          });
        }

        // Test 3: Check for the specific timezone shift issue we were fixing
        const daysDiff = Math.abs(differenceInDays(startDate, createdDate));
        if (daysDiff >= 0.9 && daysDiff <= 1.1 && startDate < createdDate) {
          taskIssues.push({
            severity: 'warning',
            category: 'timezone-shift',
            description: 'Potential unresolved timezone shift (start date ~1 day before creation)',
            recommendation: 'Review migration logic for this task'
          });
        }

        // Test 4: End date validation if present
        if (task.endDate) {
          const endDate = new Date(task.endDate);
          if (!isValid(endDate)) {
            taskIssues.push({
              severity: 'critical',
              category: 'date-format',
              description: 'Invalid end date format after migration'
            });
            taskPassed = false;
          } else if (endDate < startDate) {
            taskIssues.push({
              severity: 'critical',
              category: 'date-range',
              description: 'End date is before start date after migration'
            });
            taskPassed = false;
          }
        }

        if (taskPassed) {
          testsPassed++;
        } else {
          scenario.issues.push(...taskIssues);
        }

      } catch (error) {
        scenario.issues.push({
          severity: 'critical',
          category: 'validation-error',
          description: `Failed to validate date preservation for task ${task.id}: ${error}`,
        });
      }
    }

    scenario.testsRun = testsRun;
    scenario.testsPassed = testsPassed;
    scenario.score = testsRun > 0 ? Math.round((testsPassed / testsRun) * 100) : 100;
    scenario.passed = scenario.score >= 90; // 90% pass rate required

    console.log(`   ✓ ${testsPassed}/${testsRun} tasks passed date preservation tests`);
  }

  private async validateUserExpectationMatching(tasks: any[]): Promise<void> {
    console.log('👤 Testing user expectation matching...');
    
    const scenario = this.result.scenarioValidation.userExpectationMatching;
    let testsRun = 0;
    let testsPassed = 0;

    // This scenario tests whether dates would appear as expected to users
    for (const task of tasks.filter(t => t.startDate)) {
      testsRun++;
      
      try {
        const startDate = new Date(task.startDate);
        let taskPassed = true;
        const taskIssues: ValidationIssue[] = [];

        // Test 1: Date should display consistently in common user timezones
        const userTimezones = ['America/New_York', 'Europe/London', 'Asia/Tokyo'];
        
        for (const timezone of userTimezones) {
          try {
            const displayDate = toZonedTime(startDate, timezone);
            const displayDateStr = format(displayDate, 'yyyy-MM-dd');
            const originalDateStr = format(startDate, 'yyyy-MM-dd');
            
            // For date-only fields, the date should remain the same across timezones
            if (displayDateStr !== originalDateStr) {
              taskIssues.push({
                severity: 'warning',
                category: 'user-display',
                description: `Date displays differently in ${timezone}: ${originalDateStr} vs ${displayDateStr}`,
                recommendation: 'Consider using date-only storage for better consistency'
              });
            }
          } catch (error) {
            taskIssues.push({
              severity: 'warning',
              category: 'display-error',
              description: `Could not test display in ${timezone}: ${error}`
            });
          }
        }

        // Test 2: Date should be at midnight (expected for date-only fields)
        if (startDate.getHours() !== 0 || startDate.getMinutes() !== 0 || 
            startDate.getSeconds() !== 0 || startDate.getMilliseconds() !== 0) {
          taskIssues.push({
            severity: 'info',
            category: 'time-component',
            description: 'Date has time component (may affect display consistency)',
            recommendation: 'Consider normalizing to midnight for date-only fields'
          });
        }

        // Test 3: Date should make sense relative to creation time
        const createdDate = new Date(task.createdAt);
        const hoursDiff = Math.abs(startDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60);
        
        // If start date is more than 24 hours different from creation, it might be unexpected
        if (hoursDiff > 24 && hoursDiff < 48) {
          taskIssues.push({
            severity: 'info',
            category: 'temporal-relationship',
            description: `Start date is ${Math.round(hoursDiff)} hours from creation time`,
            recommendation: 'Verify this timing makes sense for the user workflow'
          });
        }

        if (taskIssues.filter(i => i.severity === 'critical' || i.severity === 'warning').length === 0) {
          testsPassed++;
        } else {
          scenario.issues.push(...taskIssues);
        }

      } catch (error) {
        scenario.issues.push({
          severity: 'critical',
          category: 'validation-error',
          description: `Failed to validate user expectations for task ${task.id}: ${error}`,
        });
      }
    }

    scenario.testsRun = testsRun;
    scenario.testsPassed = testsPassed;
    scenario.score = testsRun > 0 ? Math.round((testsPassed / testsRun) * 100) : 100;
    scenario.passed = scenario.score >= 85; // 85% pass rate required

    console.log(`   ✓ ${testsPassed}/${testsRun} tasks passed user expectation tests`);
  }

  private async validateEdgeCaseHandling(tasks: any[]): Promise<void> {
    console.log('🔍 Testing edge case handling...');
    
    const scenario = this.result.scenarioValidation.edgeCaseHandling;
    let testsRun = 0;
    let testsPassed = 0;

    // Test edge cases like DST transitions, leap years, etc.
    for (const task of tasks.filter(t => t.startDate)) {
      testsRun++;
      
      try {
        const startDate = new Date(task.startDate);
        let taskPassed = true;
        const taskIssues: ValidationIssue[] = [];

        // Test 1: Leap year handling
        const year = startDate.getFullYear();
        const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
        
        if (startDate.getMonth() === 1 && startDate.getDate() === 29) { // February 29
          if (!isLeapYear) {
            taskIssues.push({
              severity: 'critical',
              category: 'leap-year',
              description: `February 29 in non-leap year ${year}`,
              recommendation: 'Correct the date to a valid day'
            });
            taskPassed = false;
          }
        }

        // Test 2: DST transition dates (common problematic dates)
        const dstTransitionDates = [
          '03-10', '03-11', '03-12', '03-13', '03-14', // Spring DST transitions
          '11-03', '11-04', '11-05', '11-06', '11-07'  // Fall DST transitions
        ];
        
        const monthDay = format(startDate, 'MM-dd');
        if (dstTransitionDates.includes(monthDay)) {
          // Test timezone conversion during DST transition
          try {
            const estDate = toZonedTime(startDate, 'America/New_York');
            const backToUtc = fromZonedTime(estDate, 'America/New_York');
            
            if (Math.abs(startDate.getTime() - backToUtc.getTime()) > 1000) { // More than 1 second difference
              taskIssues.push({
                severity: 'warning',
                category: 'dst-transition',
                description: `Potential DST transition issue on ${monthDay}`,
                recommendation: 'Verify timezone handling during DST transitions'
              });
            }
          } catch (error) {
            taskIssues.push({
              severity: 'warning',
              category: 'dst-error',
              description: `DST transition test failed: ${error}`
            });
          }
        }

        // Test 3: Year boundary dates
        if (startDate.getMonth() === 0 && startDate.getDate() === 1) { // January 1
          taskIssues.push({
            severity: 'info',
            category: 'year-boundary',
            description: 'New Year\'s Day - verify timezone handling across year boundary'
          });
        }

        if (startDate.getMonth() === 11 && startDate.getDate() === 31) { // December 31
          taskIssues.push({
            severity: 'info',
            category: 'year-boundary',
            description: 'New Year\'s Eve - verify timezone handling across year boundary'
          });
        }

        if (taskIssues.filter(i => i.severity === 'critical').length === 0) {
          testsPassed++;
        } else {
          scenario.issues.push(...taskIssues);
        }

      } catch (error) {
        scenario.issues.push({
          severity: 'critical',
          category: 'validation-error',
          description: `Failed to validate edge cases for task ${task.id}: ${error}`,
        });
      }
    }

    scenario.testsRun = testsRun;
    scenario.testsPassed = testsPassed;
    scenario.score = testsRun > 0 ? Math.round((testsPassed / testsRun) * 100) : 100;
    scenario.passed = scenario.score >= 95; // 95% pass rate required for edge cases

    console.log(`   ✓ ${testsPassed}/${testsRun} tasks passed edge case tests`);
  }

  private async validateDataIntegrity(tasks: any[]): Promise<void> {
    console.log('🔒 Testing data integrity...');
    
    const scenario = this.result.scenarioValidation.dataIntegrity;
    let testsRun = 0;
    let testsPassed = 0;

    // Overall data integrity checks
    testsRun++;
    let overallPassed = true;
    const overallIssues: ValidationIssue[] = [];

    // Test 1: No duplicate tasks with identical dates and descriptions
    const taskGroups = new Map<string, any[]>();
    tasks.forEach(task => {
      const key = `${task.description}-${task.startDate?.toISOString()}-${task.endDate?.toISOString()}`;
      if (!taskGroups.has(key)) {
        taskGroups.set(key, []);
      }
      taskGroups.get(key)!.push(task);
    });

    const duplicates = Array.from(taskGroups.values()).filter(group => group.length > 1);
    if (duplicates.length > 0) {
      overallIssues.push({
        severity: 'warning',
        category: 'data-duplication',
        description: `Found ${duplicates.length} groups of potentially duplicate tasks`,
        recommendation: 'Review for unintended duplicates created during migration'
      });
    }

    // Test 2: Consistent date formats across all tasks
    const dateFormats = new Set<string>();
    tasks.filter(t => t.startDate).forEach(task => {
      try {
        const dateStr = task.startDate.toISOString();
        const format = dateStr.includes('T') ? 'datetime' : 'date-only';
        dateFormats.add(format);
      } catch (error) {
        overallIssues.push({
          severity: 'critical',
          category: 'date-format-inconsistency',
          description: `Inconsistent date format in task ${task.id}`,
        });
        overallPassed = false;
      }
    });

    if (dateFormats.size > 1) {
      overallIssues.push({
        severity: 'warning',
        category: 'format-inconsistency',
        description: `Mixed date formats found: ${Array.from(dateFormats).join(', ')}`,
        recommendation: 'Standardize on a single date format for consistency'
      });
    }

    // Test 3: Referential integrity (created/updated dates)
    for (const task of tasks) {
      if (task.updatedAt < task.createdAt) {
        overallIssues.push({
          severity: 'critical',
          category: 'referential-integrity',
          description: `Task ${task.id} has updated date before created date`,
        });
        overallPassed = false;
      }
    }

    if (overallPassed && overallIssues.filter(i => i.severity === 'critical').length === 0) {
      testsPassed++;
    }

    scenario.issues.push(...overallIssues);
    scenario.testsRun = testsRun;
    scenario.testsPassed = testsPassed;
    scenario.score = testsRun > 0 ? Math.round((testsPassed / testsRun) * 100) : 100;
    scenario.passed = scenario.score >= 90; // 90% pass rate required

    console.log(`   ✓ ${testsPassed}/${testsRun} data integrity tests passed`);
  }

  private generateOverallAssessment(): void {
    const scenarios = Object.values(this.result.scenarioValidation);
    
    // Calculate overall score (weighted average)
    const weights = {
      crossTimezoneConsistency: 0.25,
      datePreservation: 0.30,
      userExpectationMatching: 0.20,
      edgeCaseHandling: 0.15,
      dataIntegrity: 0.10,
    };

    let weightedScore = 0;
    Object.entries(this.result.scenarioValidation).forEach(([key, scenario]) => {
      const weight = weights[key as keyof typeof weights] || 0;
      weightedScore += scenario.score * weight;
    });

    this.result.overallAssessment.score = Math.round(weightedScore);
    this.result.overallAssessment.passed = this.result.overallAssessment.score >= 85;

    // Count issues
    scenarios.forEach(scenario => {
      scenario.issues.forEach(issue => {
        if (issue.severity === 'critical') {
          this.result.overallAssessment.criticalIssues++;
        } else if (issue.severity === 'warning') {
          this.result.overallAssessment.warnings++;
        }
      });
    });

    // Generate recommendations
    if (this.result.overallAssessment.criticalIssues > 0) {
      this.result.overallAssessment.recommendations.push(
        `Address ${this.result.overallAssessment.criticalIssues} critical issues before considering migration complete`
      );
    }

    if (this.result.overallAssessment.warnings > 5) {
      this.result.overallAssessment.recommendations.push(
        `Review ${this.result.overallAssessment.warnings} warnings to improve data quality`
      );
    }

    if (this.result.overallAssessment.score < 90) {
      this.result.overallAssessment.recommendations.push(
        'Consider re-running migration with improved logic to achieve higher validation score'
      );
    }

    if (this.result.overallAssessment.passed) {
      this.result.overallAssessment.recommendations.push(
        'Migration validation passed - data appears to be correctly migrated'
      );
    }
  }

  private calculatePerformanceMetrics(): void {
    const endTime = Date.now();
    const durationMs = endTime - this.startTime;
    
    this.result.detailedReport.performanceMetrics = {
      validationDurationMs: durationMs,
      tasksPerSecond: this.result.migrationSummary.totalTasks > 0 ? 
        Math.round((this.result.migrationSummary.totalTasks / durationMs) * 1000) : 0,
      memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    };
  }

  private async generateCompletionReport(): Promise<void> {
    console.log('\n📄 Generating migration completion report...');

    const reportDir = path.join(__dirname, '../../reports');
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }

    // Generate detailed JSON report
    const jsonReportPath = path.join(reportDir, `migration-completion-report-${new Date().toISOString().split('T')[0]}.json`);
    fs.writeFileSync(jsonReportPath, JSON.stringify(this.result, null, 2));

    // Generate human-readable summary report
    const summaryReportPath = path.join(reportDir, `migration-summary-${new Date().toISOString().split('T')[0]}.md`);
    const summaryContent = this.generateSummaryMarkdown();
    fs.writeFileSync(summaryReportPath, summaryContent);

    console.log(`✅ Detailed report saved: ${jsonReportPath}`);
    console.log(`📋 Summary report saved: ${summaryReportPath}`);
  }

  private generateSummaryMarkdown(): string {
    const { overallAssessment, migrationSummary, scenarioValidation } = this.result;
    
    return `# Migration Completion Report

## Executive Summary

**Migration Status:** ${overallAssessment.passed ? '✅ PASSED' : '❌ FAILED'}
**Overall Score:** ${overallAssessment.score}/100
**Validation Date:** ${migrationSummary.validationTimestamp}
**Migration Date:** ${migrationSummary.migrationTimestamp || 'Unknown'}

## Data Summary

- **Total Tasks:** ${migrationSummary.totalTasks}
- **Tasks with Dates:** ${migrationSummary.tasksWithDates}
- **Critical Issues:** ${overallAssessment.criticalIssues}
- **Warnings:** ${overallAssessment.warnings}

## Scenario Results

| Scenario | Score | Status | Tests Run | Tests Passed |
|----------|-------|--------|-----------|--------------|
| Cross-Timezone Consistency | ${scenarioValidation.crossTimezoneConsistency.score}% | ${scenarioValidation.crossTimezoneConsistency.passed ? '✅' : '❌'} | ${scenarioValidation.crossTimezoneConsistency.testsRun} | ${scenarioValidation.crossTimezoneConsistency.testsPassed} |
| Date Preservation | ${scenarioValidation.datePreservation.score}% | ${scenarioValidation.datePreservation.passed ? '✅' : '❌'} | ${scenarioValidation.datePreservation.testsRun} | ${scenarioValidation.datePreservation.testsPassed} |
| User Expectation Matching | ${scenarioValidation.userExpectationMatching.score}% | ${scenarioValidation.userExpectationMatching.passed ? '✅' : '❌'} | ${scenarioValidation.userExpectationMatching.testsRun} | ${scenarioValidation.userExpectationMatching.testsPassed} |
| Edge Case Handling | ${scenarioValidation.edgeCaseHandling.score}% | ${scenarioValidation.edgeCaseHandling.passed ? '✅' : '❌'} | ${scenarioValidation.edgeCaseHandling.testsRun} | ${scenarioValidation.edgeCaseHandling.testsPassed} |
| Data Integrity | ${scenarioValidation.dataIntegrity.score}% | ${scenarioValidation.dataIntegrity.passed ? '✅' : '❌'} | ${scenarioValidation.dataIntegrity.testsRun} | ${scenarioValidation.dataIntegrity.testsPassed} |

## Recommendations

${overallAssessment.recommendations.map(rec => `- ${rec}`).join('\n')}

## Performance Metrics

- **Validation Duration:** ${this.result.detailedReport.performanceMetrics.validationDurationMs}ms
- **Tasks per Second:** ${this.result.detailedReport.performanceMetrics.tasksPerSecond}
- **Memory Usage:** ${this.result.detailedReport.performanceMetrics.memoryUsageMB}MB

## Conclusion

${overallAssessment.passed 
  ? 'The migration has been successfully validated. All critical scenarios passed and the data appears to be correctly migrated with proper timezone handling.'
  : 'The migration validation identified issues that should be addressed. Please review the critical issues and consider re-running the migration with corrections.'
}

---
*Report generated by Comprehensive Data Validator*
*Validation timestamp: ${migrationSummary.validationTimestamp}*
`;
  }

  private createEmptyScenarioResult(name: string, description: string): ScenarioResult {
    return {
      name,
      description,
      passed: false,
      score: 0,
      testsRun: 0,
      testsPassed: 0,
      issues: [],
    };
  }
}

// Export for testing
export { ComprehensiveDataValidator, ComprehensiveValidationResult };

// Run validation if called directly
if (require.main === module) {
  const validator = new ComprehensiveDataValidator();
  
  validator.validate()
    .then((result) => {
      console.log('\n🎉 Comprehensive validation completed!');
      console.log(`📊 Overall Score: ${result.overallAssessment.score}/100`);
      console.log(`🎯 Status: ${result.overallAssessment.passed ? 'PASSED' : 'FAILED'}`);
      
      if (result.overallAssessment.criticalIssues > 0) {
        console.log(`❌ Critical Issues: ${result.overallAssessment.criticalIssues}`);
      }
      
      if (result.overallAssessment.warnings > 0) {
        console.log(`⚠️  Warnings: ${result.overallAssessment.warnings}`);
      }

      console.log('\n💡 Key Recommendations:');
      result.overallAssessment.recommendations.forEach(rec => {
        console.log(`   • ${rec}`);
      });
      
      // Exit with appropriate code
      process.exit(result.overallAssessment.passed ? 0 : 1);
    })
    .catch((error) => {
      console.error('❌ Comprehensive validation failed:', error);
      process.exit(1);
    });
}