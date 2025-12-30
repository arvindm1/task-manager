#!/usr/bin/env ts-node

/**
 * Rollback Script for Timezone Migration
 * 
 * This script provides rollback functionality for timezone data migrations.
 * It can restore data from backups or rollback data files.
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

const prisma = new PrismaClient();

interface RollbackOptions {
  backupFile?: string;
  rollbackDataFile?: string;
  dryRun: boolean;
  confirmEach: boolean;
}

interface RollbackResult {
  tasksProcessed: number;
  tasksRolledBack: number;
  errors: Array<{
    taskId: string;
    error: string;
  }>;
}

class MigrationRollback {
  private options: RollbackOptions;
  private rl: readline.Interface;

  constructor(options: RollbackOptions) {
    this.options = options;
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  async rollback(): Promise<RollbackResult> {
    console.log('🔄 Starting migration rollback...');
    console.log(`Mode: ${this.options.dryRun ? 'DRY RUN' : 'LIVE ROLLBACK'}`);

    const result: RollbackResult = {
      tasksProcessed: 0,
      tasksRolledBack: 0,
      errors: [],
    };

    try {
      let rollbackData: any;

      // Load rollback data
      if (this.options.rollbackDataFile) {
        rollbackData = await this.loadRollbackData(this.options.rollbackDataFile);
      } else if (this.options.backupFile) {
        rollbackData = await this.loadBackupData(this.options.backupFile);
      } else {
        // Try to find the most recent rollback data file
        rollbackData = await this.findLatestRollbackData();
      }

      if (!rollbackData || Object.keys(rollbackData).length === 0) {
        console.log('❌ No rollback data found');
        return result;
      }

      console.log(`📊 Found rollback data for ${Object.keys(rollbackData).length} tasks`);

      // Confirm rollback
      if (!this.options.dryRun) {
        const confirmed = await this.confirmRollback(Object.keys(rollbackData).length);
        if (!confirmed) {
          console.log('❌ Rollback cancelled by user');
          return result;
        }
      }

      // Process each task
      for (const [taskId, originalData] of Object.entries(rollbackData)) {
        result.tasksProcessed++;

        try {
          if (this.options.confirmEach && !this.options.dryRun) {
            const confirmTask = await this.confirmTaskRollback(taskId, originalData as any);
            if (!confirmTask) {
              console.log(`⏭️  Skipped task ${taskId}`);
              continue;
            }
          }

          if (this.options.dryRun) {
            console.log(`[DRY RUN] Would rollback task ${taskId}:`);
            console.log(`  - Start date: ${(originalData as any).startDate}`);
            console.log(`  - End date: ${(originalData as any).endDate}`);
          } else {
            await this.rollbackTask(taskId, originalData as any);
            result.tasksRolledBack++;
            console.log(`✅ Rolled back task ${taskId}`);
          }
        } catch (error) {
          result.errors.push({
            taskId,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          console.log(`❌ Failed to rollback task ${taskId}: ${error}`);
        }
      }

      return result;

    } catch (error) {
      console.error('❌ Rollback failed:', error);
      throw error;
    } finally {
      this.rl.close();
      await prisma.$disconnect();
    }
  }

  private async loadRollbackData(filePath: string): Promise<any> {
    console.log(`📂 Loading rollback data from: ${filePath}`);
    
    if (!fs.existsSync(filePath)) {
      throw new Error(`Rollback data file not found: ${filePath}`);
    }

    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  }

  private async loadBackupData(filePath: string): Promise<any> {
    console.log(`📂 Loading backup data from: ${filePath}`);
    
    if (!fs.existsSync(filePath)) {
      throw new Error(`Backup file not found: ${filePath}`);
    }

    const data = fs.readFileSync(filePath, 'utf8');
    const tasks = JSON.parse(data);
    
    // Convert backup format to rollback format
    const rollbackData: any = {};
    tasks.forEach((task: any) => {
      rollbackData[task.id] = {
        startDate: task.startDate,
        endDate: task.endDate,
      };
    });

    return rollbackData;
  }

  private async findLatestRollbackData(): Promise<any> {
    console.log('🔍 Looking for latest rollback data...');
    
    const backupPath = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupPath)) {
      throw new Error('No backup directory found');
    }

    const files = fs.readdirSync(backupPath);
    const rollbackFiles = files
      .filter(file => file.startsWith('rollback-data-') && file.endsWith('.json'))
      .sort()
      .reverse();

    if (rollbackFiles.length === 0) {
      throw new Error('No rollback data files found');
    }

    const latestFile = path.join(backupPath, rollbackFiles[0]);
    console.log(`📂 Using latest rollback data: ${latestFile}`);
    
    return this.loadRollbackData(latestFile);
  }

  private async rollbackTask(taskId: string, originalData: any): Promise<void> {
    const updateData: any = {};

    if (originalData.startDate !== undefined) {
      updateData.startDate = originalData.startDate ? new Date(originalData.startDate) : null;
    }

    if (originalData.endDate !== undefined) {
      updateData.endDate = originalData.endDate ? new Date(originalData.endDate) : null;
    }

    await prisma.task.update({
      where: { id: taskId },
      data: updateData,
    });
  }

  private async confirmRollback(taskCount: number): Promise<boolean> {
    console.log('\n⚠️  ROLLBACK CONFIRMATION');
    console.log('This will restore task dates to their previous values.');
    console.log(`Tasks to rollback: ${taskCount}`);
    
    return new Promise((resolve) => {
      this.rl.question('\nDo you want to proceed with the rollback? (yes/no): ', (answer) => {
        resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
      });
    });
  }

  private async confirmTaskRollback(taskId: string, originalData: any): Promise<boolean> {
    console.log(`\n🔄 Rollback task ${taskId}?`);
    console.log(`  Start date: ${originalData.startDate}`);
    console.log(`  End date: ${originalData.endDate}`);
    
    return new Promise((resolve) => {
      this.rl.question('Rollback this task? (y/n/q to quit): ', (answer) => {
        if (answer.toLowerCase() === 'q') {
          process.exit(0);
        }
        resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
      });
    });
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Migration Rollback Tool');
    console.log('');
    console.log('Usage: npm run rollback:timezone [options]');
    console.log('');
    console.log('Options:');
    console.log('  --help, -h              Show this help message');
    console.log('  --dry-run               Show what would be rolled back without making changes');
    console.log('  --backup-file <path>    Use specific backup file for rollback');
    console.log('  --rollback-file <path>  Use specific rollback data file');
    console.log('  --confirm-each          Confirm each task rollback individually');
    console.log('  --list-backups          List available backup files');
    console.log('');
    console.log('Examples:');
    console.log('  npm run rollback:timezone --dry-run');
    console.log('  npm run rollback:timezone --backup-file ./backups/backup-tasks-2024-12-30.json');
    console.log('  npm run rollback:timezone --rollback-file ./backups/rollback-data-2024-12-30.json');
    return;
  }

  if (args.includes('--list-backups')) {
    const backupPath = path.join(__dirname, '../../backups');
    if (fs.existsSync(backupPath)) {
      const files = fs.readdirSync(backupPath);
      const backupFiles = files.filter(file => 
        file.startsWith('backup-tasks-') || file.startsWith('rollback-data-')
      );
      
      console.log('📂 Available backup files:');
      backupFiles.forEach(file => {
        const filePath = path.join(backupPath, file);
        const stats = fs.statSync(filePath);
        console.log(`  - ${file} (${stats.size} bytes, ${stats.mtime.toISOString()})`);
      });
    } else {
      console.log('❌ No backup directory found');
    }
    return;
  }

  const options: RollbackOptions = {
    dryRun: args.includes('--dry-run'),
    confirmEach: args.includes('--confirm-each'),
  };

  // Get backup file path
  const backupFileIndex = args.indexOf('--backup-file');
  if (backupFileIndex !== -1 && backupFileIndex + 1 < args.length) {
    options.backupFile = args[backupFileIndex + 1];
  }

  // Get rollback data file path
  const rollbackFileIndex = args.indexOf('--rollback-file');
  if (rollbackFileIndex !== -1 && rollbackFileIndex + 1 < args.length) {
    options.rollbackDataFile = args[rollbackFileIndex + 1];
  }

  console.log('🔄 Timezone Migration Rollback Tool');
  console.log('===================================');
  console.log(`Dry run: ${options.dryRun}`);
  console.log(`Confirm each: ${options.confirmEach}`);
  console.log(`Backup file: ${options.backupFile || 'auto-detect'}`);
  console.log(`Rollback file: ${options.rollbackDataFile || 'auto-detect'}`);

  const rollback = new MigrationRollback(options);
  
  try {
    const result = await rollback.rollback();
    
    console.log('\n📋 Rollback Summary:');
    console.log(`Tasks processed: ${result.tasksProcessed}`);
    console.log(`Tasks rolled back: ${result.tasksRolledBack}`);
    
    if (result.errors.length > 0) {
      console.log(`\n❌ Errors encountered: ${result.errors.length}`);
      result.errors.slice(0, 5).forEach(error => {
        console.log(`  - Task ${error.taskId}: ${error.error}`);
      });
    }
    
    console.log('\n✅ Rollback completed');
    
  } catch (error) {
    console.error('❌ Rollback failed:', error);
    process.exit(1);
  }
}

// Export for testing
export { MigrationRollback, RollbackOptions, RollbackResult };

// Run rollback if called directly
if (require.main === module) {
  main();
}