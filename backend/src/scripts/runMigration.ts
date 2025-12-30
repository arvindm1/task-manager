#!/usr/bin/env ts-node

/**
 * Migration Runner Script
 * 
 * This script orchestrates the complete data migration process:
 * 1. Analysis of existing data
 * 2. Migration execution with safety checks
 * 3. Post-migration validation
 * 4. Reporting and rollback procedures
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { analyzeTimezoneData } from './analyzeTimezoneData';
import { TimezoneMigrator, MigrationOptions } from './migrateTimezoneData';
import { DataValidator } from './validateMigratedData';
import * as readline from 'readline';
import * as fs from 'fs';
import * as path from 'path';

interface MigrationReport {
  timestamp: string;
  preAnalysis: any;
  migrationResult: any;
  postValidation: any;
  success: boolean;
  recommendations: string[];
}

class MigrationRunner {
  private rl: readline.Interface;
  private report: MigrationReport;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    this.report = {
      timestamp: new Date().toISOString(),
      preAnalysis: null,
      migrationResult: null,
      postValidation: null,
      success: false,
      recommendations: [],
    };
  }

  async run(): Promise<void> {
    console.log('🚀 Timezone Data Migration Runner');
    console.log('==================================');
    console.log('This tool will analyze, migrate, and validate your timezone data.\n');

    try {
      // Step 1: Pre-migration analysis
      console.log('📊 Step 1: Analyzing existing data...');
      this.report.preAnalysis = await analyzeTimezoneData();
      
      if (this.report.preAnalysis.recommendations.length === 0) {
        console.log('✅ No timezone-related issues found. Migration not needed.');
        this.report.success = true;
        this.report.recommendations.push('No migration required - data is already correct');
        return;
      }

      console.log(`\n⚠️  Found ${this.report.preAnalysis.recommendations.length} potential issues:`);
      this.report.preAnalysis.recommendations.forEach((rec: string, index: number) => {
        console.log(`  ${index + 1}. ${rec}`);
      });

      // Step 2: Get migration options
      const options = await this.getMigrationOptions();
      
      // Step 3: Execute migration
      console.log('\n🔧 Step 2: Executing migration...');
      const migrator = new TimezoneMigrator(options);
      this.report.migrationResult = await migrator.migrate();

      if (this.report.migrationResult.tasksFixed === 0 && !options.dryRun) {
        console.log('ℹ️  No tasks required fixing.');
        this.report.success = true;
        this.report.recommendations.push('No tasks required migration');
        return;
      }

      // Step 4: Post-migration validation (only for live migrations)
      if (!options.dryRun && this.report.migrationResult.tasksFixed > 0) {
        console.log('\n🔍 Step 3: Validating migrated data...');
        const validator = new DataValidator();
        this.report.postValidation = await validator.validate();

        // Determine success based on validation results
        this.report.success = this.report.postValidation.criticalIssues === 0;

        if (this.report.success) {
          this.report.recommendations.push('Migration completed successfully with no critical issues');
        } else {
          this.report.recommendations.push(`Migration completed but ${this.report.postValidation.criticalIssues} critical issues remain`);
        }

        if (this.report.postValidation.warnings > 0) {
          this.report.recommendations.push(`${this.report.postValidation.warnings} warnings found - review recommended`);
        }
      } else if (options.dryRun) {
        this.report.success = true;
        this.report.recommendations.push('Dry run completed - review results and run with --live to execute');
      }

      // Step 5: Generate final report
      await this.generateFinalReport();

    } catch (error) {
      console.error('❌ Migration failed:', error);
      this.report.success = false;
      this.report.recommendations.push(`Migration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    } finally {
      this.rl.close();
    }
  }

  private async getMigrationOptions(): Promise<MigrationOptions> {
    console.log('\n⚙️  Migration Configuration:');
    
    const dryRun = await this.askQuestion(
      'Run in dry-run mode first? (recommended) (y/n): ',
      'y'
    ) === 'y';

    let options: MigrationOptions = {
      dryRun,
      fixInvalidDates: true,
      fixDateRanges: true,
      fixTimezoneShifts: true,
      defaultTimezone: 'UTC',
      backupBeforeMigration: true,
    };

    if (!dryRun) {
      console.log('\n⚠️  LIVE MIGRATION MODE');
      console.log('This will modify your database. Additional options:');
      
      options.fixInvalidDates = await this.askQuestion(
        'Fix invalid dates? (y/n): ',
        'y'
      ) === 'y';

      options.fixDateRanges = await this.askQuestion(
        'Fix incorrect date ranges? (y/n): ',
        'y'
      ) === 'y';

      options.fixTimezoneShifts = await this.askQuestion(
        'Fix potential timezone shifts? (y/n): ',
        'y'
      ) === 'y';

      options.backupBeforeMigration = await this.askQuestion(
        'Create backup before migration? (y/n): ',
        'y'
      ) === 'y';

      const customTimezone = await this.askQuestion(
        'Default timezone for fallbacks (UTC): ',
        'UTC'
      );
      options.defaultTimezone = customTimezone || 'UTC';
    }

    return options;
  }

  private async askQuestion(question: string, defaultAnswer?: string): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(question, (answer) => {
        resolve(answer.trim() || defaultAnswer || '');
      });
    });
  }

  private async generateFinalReport(): Promise<void> {
    console.log('\n📋 Migration Complete!');
    console.log('=====================');

    // Summary
    console.log(`Status: ${this.report.success ? '✅ SUCCESS' : '❌ FAILED'}`);
    console.log(`Timestamp: ${this.report.timestamp}`);

    if (this.report.migrationResult) {
      console.log(`Tasks analyzed: ${this.report.migrationResult.tasksAnalyzed}`);
      console.log(`Tasks fixed: ${this.report.migrationResult.tasksFixed}`);
      
      if (this.report.migrationResult.issuesFixed) {
        console.log(`Issues fixed:`);
        console.log(`  - Invalid dates: ${this.report.migrationResult.issuesFixed.invalidDates}`);
        console.log(`  - Date ranges: ${this.report.migrationResult.issuesFixed.dateRanges}`);
        console.log(`  - Timezone shifts: ${this.report.migrationResult.issuesFixed.timezoneShifts}`);
      }

      if (this.report.migrationResult.errors?.length > 0) {
        console.log(`Errors: ${this.report.migrationResult.errors.length}`);
      }
    }

    if (this.report.postValidation) {
      console.log(`Post-validation:`);
      console.log(`  - Critical issues: ${this.report.postValidation.criticalIssues}`);
      console.log(`  - Warnings: ${this.report.postValidation.warnings}`);
    }

    // Recommendations
    console.log('\n💡 Recommendations:');
    this.report.recommendations.forEach((rec, index) => {
      console.log(`  ${index + 1}. ${rec}`);
    });

    // Save detailed report
    const reportPath = path.join(__dirname, '../../reports');
    if (!fs.existsSync(reportPath)) {
      fs.mkdirSync(reportPath, { recursive: true });
    }

    const reportFile = path.join(reportPath, `migration-report-${new Date().toISOString().split('T')[0]}.json`);
    fs.writeFileSync(reportFile, JSON.stringify(this.report, null, 2));

    console.log(`\n📄 Detailed report saved to: ${reportFile}`);

    // Rollback instructions
    if (this.report.migrationResult?.backupCreated) {
      console.log('\n🔄 Rollback Instructions:');
      console.log('If you need to rollback this migration:');
      console.log(`1. Restore from backup: ${this.report.migrationResult.backupCreated}`);
      console.log('2. Use your database restore procedures');
      console.log('3. Contact support if needed');
    }
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Timezone Data Migration Runner');
    console.log('');
    console.log('Usage: npm run migrate:timezone [options]');
    console.log('');
    console.log('Options:');
    console.log('  --help, -h          Show this help message');
    console.log('  --analysis-only     Run analysis only, no migration');
    console.log('  --validation-only   Run validation only (post-migration)');
    console.log('');
    console.log('Interactive mode will prompt for all options if none provided.');
    return;
  }

  if (args.includes('--analysis-only')) {
    console.log('📊 Running analysis only...');
    const result = await analyzeTimezoneData();
    console.log('\n✅ Analysis completed');
    return;
  }

  if (args.includes('--validation-only')) {
    console.log('🔍 Running validation only...');
    const validator = new DataValidator();
    const result = await validator.validate();
    console.log('\n✅ Validation completed');
    return;
  }

  // Run full migration process
  const runner = new MigrationRunner();
  await runner.run();
}

// Export for testing
export { MigrationRunner };

// Run if called directly
if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Migration runner failed:', error);
    process.exit(1);
  });
}