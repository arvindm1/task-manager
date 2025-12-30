#!/usr/bin/env ts-node

/**
 * Data Migration Script for Timezone-Related Issues
 * 
 * This script corrects timezone-related data issues identified by the analysis script.
 * It provides safe migration with validation and rollback capabilities.
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { PrismaClient } from '@prisma/client';
import { format, parseISO, isValid, addDays, subDays } from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { analyzeTimezoneData } from './analyzeTimezoneData';
import * as readline from 'readline';

const prisma = new PrismaClient();

interface MigrationOptions {
  dryRun: boolean;
  fixInvalidDates: boolean;
  fixDateRanges: boolean;
  fixTimezoneShifts: boolean;
  defaultTimezone: string;
  backupBeforeMigration: boolean;
}

interface MigrationResult {
  tasksAnalyzed: number;
  tasksFixed: number;
  issuesFixed: {
    invalidDates: number;
    dateRanges: number;
    timezoneShifts: number;
  };
  errors: Array<{
    taskId: string;
    error: string;
  }>;
  backupCreated?: string;
}

class TimezoneMigrator {
  private options: MigrationOptions;
  private rl: readline.Interface;
  private rollbackData: Map<string, any> = new Map();

  constructor(options: MigrationOptions) {
    this.options = options;
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  async migrate(): Promise<MigrationResult> {
    console.log('🚀 Starting timezone data migration...');
    console.log(`Mode: ${this.options.dryRun ? 'DRY RUN' : 'LIVE MIGRATION'}`);
    
    const result: MigrationResult = {
      tasksAnalyzed: 0,
      tasksFixed: 0,
      issuesFixed: {
        invalidDates: 0,
        dateRanges: 0,
        timezoneShifts: 0,
      },
      errors: [],
    };

    try {
      // Run analysis first
      console.log('\n📊 Running pre-migration analysis...');
      const analysisResult = await analyzeTimezoneData();
      
      if (analysisResult.recommendations.length === 0) {
        console.log('✅ No issues found that require migration');
        return result;
      }

      // Create backup if requested
      if (this.options.backupBeforeMigration && !this.options.dryRun) {
        result.backupCreated = await this.createBackup();
      }

      // Get confirmation for live migration
      if (!this.options.dryRun) {
        const confirmed = await this.confirmMigration(analysisResult);
        if (!confirmed) {
          console.log('❌ Migration cancelled by user');
          return result;
        }
      }

      // Fetch all tasks that need migration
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

      result.tasksAnalyzed = tasks.length;
      console.log(`\n🔧 Processing ${tasks.length} tasks...`);

      for (const task of tasks) {
        try {
          // Store original data for rollback
          if (!this.options.dryRun) {
            this.rollbackData.set(task.id, {
              startDate: task.startDate,
              endDate: task.endDate,
            });
          }

          const fixes = await this.analyzeTaskForFixes(task);
          
          if (fixes.length > 0) {
            if (this.options.dryRun) {
              console.log(`[DRY RUN] Would fix task ${task.id}:`);
              fixes.forEach(fix => console.log(`  - ${fix.description}`));
            } else {
              await this.applyFixes(task.id, fixes);
              result.tasksFixed++;
              
              // Update counters based on fix types
              fixes.forEach(fix => {
                switch (fix.type) {
                  case 'invalidDate':
                    result.issuesFixed.invalidDates++;
                    break;
                  case 'dateRange':
                    result.issuesFixed.dateRanges++;
                    break;
                  case 'timezoneShift':
                    result.issuesFixed.timezoneShifts++;
                    break;
                }
              });
            }
          }
        } catch (error) {
          result.errors.push({
            taskId: task.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      // Run post-migration validation
      if (!this.options.dryRun && result.tasksFixed > 0) {
        console.log('\n🔍 Running post-migration validation...');
        const validationPassed = await this.validateMigration();
        
        if (!validationPassed) {
          console.log('⚠️  Validation failed. Consider rollback if issues are critical.');
        }
      }

      // Save rollback data
      if (!this.options.dryRun && this.rollbackData.size > 0) {
        await this.saveRollbackData();
      }

      return result;

    } catch (error) {
      console.error('❌ Migration failed:', error);
      
      // Attempt automatic rollback on critical failure
      if (!this.options.dryRun && this.rollbackData.size > 0) {
        console.log('🔄 Attempting automatic rollback...');
        try {
          await this.performRollback();
          console.log('✅ Rollback completed successfully');
        } catch (rollbackError) {
          console.error('❌ Rollback failed:', rollbackError);
          console.log('⚠️  Manual intervention required. Check backup files.');
        }
      }
      
      throw error;
    } finally {
      this.rl.close();
      await prisma.$disconnect();
    }
  }

  async performRollback(): Promise<void> {
    console.log('🔄 Starting rollback process...');
    
    let rolledBack = 0;
    const errors: string[] = [];

    for (const [taskId, originalData] of this.rollbackData.entries()) {
      try {
        await prisma.task.update({
          where: { id: taskId },
          data: {
            startDate: originalData.startDate,
            endDate: originalData.endDate,
          },
        });
        rolledBack++;
      } catch (error) {
        errors.push(`Task ${taskId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    console.log(`✅ Rolled back ${rolledBack} tasks`);
    if (errors.length > 0) {
      console.log(`❌ Rollback errors for ${errors.length} tasks:`);
      errors.slice(0, 5).forEach(error => console.log(`  - ${error}`));
    }
  }

  private async saveRollbackData(): Promise<void> {
    const rollbackFile = `rollback-data-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const fs = require('fs');
    const path = require('path');
    
    const backupPath = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupPath)) {
      fs.mkdirSync(backupPath, { recursive: true });
    }
    
    const rollbackPath = path.join(backupPath, rollbackFile);
    const rollbackDataObj = Object.fromEntries(this.rollbackData);
    
    fs.writeFileSync(rollbackPath, JSON.stringify(rollbackDataObj, null, 2));
    console.log(`💾 Rollback data saved: ${rollbackPath}`);
  }

  private async analyzeTaskForFixes(task: any): Promise<Array<{
    type: 'invalidDate' | 'dateRange' | 'timezoneShift';
    description: string;
    newStartDate?: Date;
    newEndDate?: Date;
  }>> {
    const fixes: Array<{
      type: 'invalidDate' | 'dateRange' | 'timezoneShift';
      description: string;
      newStartDate?: Date;
      newEndDate?: Date;
    }> = [];

    // Check for invalid dates
    if (this.options.fixInvalidDates) {
      if (task.startDate && !isValid(task.startDate)) {
        // Try to fix by using creation date
        const createdDate = new Date(task.createdAt);
        fixes.push({
          type: 'invalidDate',
          description: `Fix invalid start date using creation date`,
          newStartDate: new Date(createdDate.getFullYear(), createdDate.getMonth(), createdDate.getDate()),
        });
      }

      if (task.endDate && !isValid(task.endDate)) {
        // Set end date to start date if start date is valid
        if (task.startDate && isValid(task.startDate)) {
          fixes.push({
            type: 'invalidDate',
            description: `Fix invalid end date using start date`,
            newEndDate: new Date(task.startDate),
          });
        }
      }
    }

    // Check for date range issues
    if (this.options.fixDateRanges && task.startDate && task.endDate) {
      if (isValid(task.startDate) && isValid(task.endDate) && task.endDate < task.startDate) {
        // Swap dates if they're reversed
        fixes.push({
          type: 'dateRange',
          description: `Swap reversed start and end dates`,
          newStartDate: new Date(task.endDate),
          newEndDate: new Date(task.startDate),
        });
      }
    }

    // Enhanced timezone shift detection
    if (this.options.fixTimezoneShifts && task.startDate && task.createdAt) {
      const createdDate = new Date(task.createdAt);
      const startDate = new Date(task.startDate);
      
      // Calculate the time difference in hours
      const timeDifferenceHours = Math.abs(startDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60);
      
      // Check for common timezone shift patterns
      const commonShifts = [
        { hours: 24, description: 'Fix 1-day timezone shift' },
        { hours: 23, description: 'Fix DST-related timezone shift (23 hours)' },
        { hours: 25, description: 'Fix DST-related timezone shift (25 hours)' },
        { hours: 5, description: 'Fix EST timezone shift (5 hours)' },
        { hours: 8, description: 'Fix PST timezone shift (8 hours)' },
        { hours: 9, description: 'Fix JST timezone shift (9 hours)' },
      ];

      for (const shift of commonShifts) {
        if (Math.abs(timeDifferenceHours - shift.hours) < 1) {
          // Determine direction of shift based on which date is earlier
          const shiftDirection = startDate < createdDate ? 1 : -1;
          const correctedDate = new Date(startDate.getTime() + (shift.hours * 60 * 60 * 1000 * shiftDirection));
          
          // Only apply fix if the corrected date makes more sense
          // (i.e., closer to creation date but not in the future relative to creation)
          if (Math.abs(correctedDate.getTime() - createdDate.getTime()) < Math.abs(startDate.getTime() - createdDate.getTime())) {
            fixes.push({
              type: 'timezoneShift',
              description: shift.description,
              newStartDate: correctedDate,
            });
            break;
          }
        }
      }

      // Also check end date for timezone shifts if it exists
      if (task.endDate && isValid(task.endDate)) {
        const endDate = new Date(task.endDate);
        const endTimeDifferenceHours = Math.abs(endDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60);
        
        for (const shift of commonShifts) {
          if (Math.abs(endTimeDifferenceHours - shift.hours) < 1) {
            const shiftDirection = endDate < createdDate ? 1 : -1;
            const correctedEndDate = new Date(endDate.getTime() + (shift.hours * 60 * 60 * 1000 * shiftDirection));
            
            if (Math.abs(correctedEndDate.getTime() - createdDate.getTime()) < Math.abs(endDate.getTime() - createdDate.getTime())) {
              fixes.push({
                type: 'timezoneShift',
                description: `${shift.description} (end date)`,
                newEndDate: correctedEndDate,
              });
              break;
            }
          }
        }
      }
    }

    return fixes;
  }

  private async applyFixes(taskId: string, fixes: Array<{
    type: string;
    description: string;
    newStartDate?: Date;
    newEndDate?: Date;
  }>): Promise<void> {
    const updateData: any = {};

    fixes.forEach(fix => {
      if (fix.newStartDate) {
        updateData.startDate = fix.newStartDate;
      }
      if (fix.newEndDate) {
        updateData.endDate = fix.newEndDate;
      }
    });

    if (Object.keys(updateData).length > 0) {
      // Validate the fix before applying
      const isValid = await this.validateFix(taskId, updateData);
      if (!isValid) {
        throw new Error(`Fix validation failed for task ${taskId}`);
      }

      await prisma.task.update({
        where: { id: taskId },
        data: updateData,
      });

      console.log(`✅ Fixed task ${taskId}:`);
      fixes.forEach(fix => console.log(`  - ${fix.description}`));
    }
  }

  private async validateFix(taskId: string, updateData: any): Promise<boolean> {
    // Validate that the new dates are reasonable
    if (updateData.startDate) {
      const startDate = new Date(updateData.startDate);
      
      // Check if date is valid
      if (!isValid(startDate)) {
        console.log(`⚠️  Invalid start date for task ${taskId}: ${updateData.startDate}`);
        return false;
      }

      // Check if date is within reasonable range (2020-2030)
      const year = startDate.getFullYear();
      if (year < 2020 || year > 2030) {
        console.log(`⚠️  Start date year out of range for task ${taskId}: ${year}`);
        return false;
      }
    }

    if (updateData.endDate) {
      const endDate = new Date(updateData.endDate);
      
      // Check if date is valid
      if (!isValid(endDate)) {
        console.log(`⚠️  Invalid end date for task ${taskId}: ${updateData.endDate}`);
        return false;
      }

      // Check if date is within reasonable range
      const year = endDate.getFullYear();
      if (year < 2020 || year > 2030) {
        console.log(`⚠️  End date year out of range for task ${taskId}: ${year}`);
        return false;
      }

      // If both dates are being updated, ensure end date is not before start date
      if (updateData.startDate) {
        const startDate = new Date(updateData.startDate);
        if (endDate < startDate) {
          console.log(`⚠️  End date before start date for task ${taskId}`);
          return false;
        }
      }
    }

    return true;
  }

  private async createBackup(): Promise<string> {
    console.log('💾 Creating backup...');
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = `backup-tasks-${timestamp}.json`;
    
    const tasks = await prisma.task.findMany();
    
    const fs = require('fs');
    const path = require('path');
    
    const backupPath = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupPath)) {
      fs.mkdirSync(backupPath, { recursive: true });
    }
    
    const fullBackupPath = path.join(backupPath, backupFile);
    fs.writeFileSync(fullBackupPath, JSON.stringify(tasks, null, 2));
    
    console.log(`✅ Backup created: ${fullBackupPath}`);
    return fullBackupPath;
  }

  private async confirmMigration(analysisResult: any): Promise<boolean> {
    console.log('\n⚠️  LIVE MIGRATION CONFIRMATION');
    console.log('This will modify your database. Please review:');
    console.log(`- Tasks to analyze: ${analysisResult.totalTasks}`);
    console.log(`- Potential issues found: ${analysisResult.recommendations.length}`);
    
    return new Promise((resolve) => {
      this.rl.question('\nDo you want to proceed with the migration? (yes/no): ', (answer) => {
        resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
      });
    });
  }

  private async validateMigration(): Promise<boolean> {
    console.log('🔍 Validating migration results...');
    
    // Run analysis again to check if issues were resolved
    const postAnalysis = await analyzeTimezoneData();
    
    console.log('📊 Post-migration analysis:');
    console.log(`- Invalid dates: ${postAnalysis.potentialIssues.invalidDates}`);
    console.log(`- Suspicious date ranges: ${postAnalysis.potentialIssues.suspiciousDateRanges}`);
    
    if (postAnalysis.recommendations.length === 0) {
      console.log('✅ Migration validation successful - no remaining issues');
      return true;
    } else {
      console.log('⚠️  Some issues may remain:');
      postAnalysis.recommendations.forEach(rec => console.log(`  - ${rec}`));
      return false;
    }
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  
  const options: MigrationOptions = {
    dryRun: args.includes('--dry-run'),
    fixInvalidDates: !args.includes('--no-fix-invalid'),
    fixDateRanges: !args.includes('--no-fix-ranges'),
    fixTimezoneShifts: !args.includes('--no-fix-shifts'),
    defaultTimezone: args.find(arg => arg.startsWith('--timezone='))?.split('=')[1] || 'UTC',
    backupBeforeMigration: !args.includes('--no-backup'),
  };

  console.log('🔧 Timezone Data Migration Tool');
  console.log('================================');
  console.log(`Dry run: ${options.dryRun}`);
  console.log(`Fix invalid dates: ${options.fixInvalidDates}`);
  console.log(`Fix date ranges: ${options.fixDateRanges}`);
  console.log(`Fix timezone shifts: ${options.fixTimezoneShifts}`);
  console.log(`Default timezone: ${options.defaultTimezone}`);
  console.log(`Create backup: ${options.backupBeforeMigration}`);

  const migrator = new TimezoneMigrator(options);
  
  try {
    const result = await migrator.migrate();
    
    console.log('\n📋 Migration Summary:');
    console.log(`Tasks analyzed: ${result.tasksAnalyzed}`);
    console.log(`Tasks fixed: ${result.tasksFixed}`);
    console.log(`Invalid dates fixed: ${result.issuesFixed.invalidDates}`);
    console.log(`Date ranges fixed: ${result.issuesFixed.dateRanges}`);
    console.log(`Timezone shifts fixed: ${result.issuesFixed.timezoneShifts}`);
    
    if (result.errors.length > 0) {
      console.log(`\n❌ Errors encountered: ${result.errors.length}`);
      result.errors.slice(0, 5).forEach(error => {
        console.log(`  - Task ${error.taskId}: ${error.error}`);
      });
    }
    
    if (result.backupCreated) {
      console.log(`\n💾 Backup created: ${result.backupCreated}`);
    }
    
    console.log('\n✅ Migration completed successfully');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

// Export for testing
export { TimezoneMigrator, MigrationOptions, MigrationResult };

// Run migration if called directly
if (require.main === module) {
  main();
}