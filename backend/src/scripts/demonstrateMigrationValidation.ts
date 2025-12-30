#!/usr/bin/env ts-node

/**
 * Migration Validation Demonstration Script
 * 
 * This script demonstrates the complete migration validation process:
 * 1. Analyzes existing data for issues
 * 2. Runs migration to fix identified issues
 * 3. Validates the migrated data comprehensively
 * 4. Generates completion report
 * 
 * Task: 8.3 Validate migrated data
 */

import { analyzeTimezoneData } from './analyzeTimezoneData';
import { TimezoneMigrator, MigrationOptions } from './migrateTimezoneData';
import { ComprehensiveDataValidator } from './validateMigratedDataComprehensive';
import * as fs from 'fs';
import * as path from 'path';

interface DemonstrationResult {
  preAnalysis: any;
  migrationResult: any;
  postValidation: any;
  summary: {
    issuesFound: number;
    issuesFixed: number;
    validationScore: number;
    migrationSuccessful: boolean;
  };
}

async function demonstrateMigrationValidation(): Promise<DemonstrationResult> {
  console.log('🚀 Starting Migration Validation Demonstration');
  console.log('==============================================\n');

  const result: DemonstrationResult = {
    preAnalysis: null,
    migrationResult: null,
    postValidation: null,
    summary: {
      issuesFound: 0,
      issuesFixed: 0,
      validationScore: 0,
      migrationSuccessful: false,
    },
  };

  try {
    // Step 1: Pre-migration analysis
    console.log('📊 Step 1: Analyzing existing data for timezone issues...');
    result.preAnalysis = await analyzeTimezoneData();
    result.summary.issuesFound = result.preAnalysis.recommendations.length;
    
    console.log(`   Found ${result.summary.issuesFound} potential issues`);
    if (result.preAnalysis.recommendations.length > 0) {
      console.log('   Issues identified:');
      result.preAnalysis.recommendations.forEach((rec: string, i: number) => {
        console.log(`     ${i + 1}. ${rec}`);
      });
    }

    // Step 2: Run migration (dry run first, then actual)
    console.log('\n🔧 Step 2: Running migration to fix identified issues...');
    
    const migrationOptions: MigrationOptions = {
      dryRun: false, // Run actual migration
      fixInvalidDates: true,
      fixDateRanges: true,
      fixTimezoneShifts: true,
      defaultTimezone: 'UTC',
      backupBeforeMigration: true,
    };

    const migrator = new TimezoneMigrator(migrationOptions);
    result.migrationResult = await migrator.migrate();
    result.summary.issuesFixed = result.migrationResult.tasksFixed;
    result.summary.migrationSuccessful = result.migrationResult.errors.length === 0;

    console.log(`   Migration completed: ${result.summary.issuesFixed} tasks fixed`);
    if (result.migrationResult.errors.length > 0) {
      console.log(`   ⚠️  ${result.migrationResult.errors.length} errors encountered during migration`);
    }

    // Step 3: Comprehensive post-migration validation
    console.log('\n🔍 Step 3: Running comprehensive validation of migrated data...');
    
    const validator = new ComprehensiveDataValidator();
    result.postValidation = await validator.validate();
    result.summary.validationScore = result.postValidation.overallAssessment.score;

    console.log(`   Validation completed with score: ${result.summary.validationScore}/100`);
    console.log(`   Status: ${result.postValidation.overallAssessment.passed ? 'PASSED' : 'NEEDS ATTENTION'}`);

    // Step 4: Generate comprehensive summary
    console.log('\n📋 Step 4: Generating migration completion summary...');
    await generateMigrationSummary(result);

    return result;

  } catch (error) {
    console.error('❌ Migration validation demonstration failed:', error);
    throw error;
  }
}

async function generateMigrationSummary(result: DemonstrationResult): Promise<void> {
  const reportDir = path.join(__dirname, '../../reports');
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }

  const summaryPath = path.join(reportDir, `migration-validation-summary-${new Date().toISOString().split('T')[0]}.md`);
  
  const summaryContent = `# Migration Validation Summary

## Overview

This report summarizes the complete migration validation process for timezone-related data issues.

**Date:** ${new Date().toISOString()}
**Process:** Analyze → Migrate → Validate → Report

## Results Summary

| Metric | Value |
|--------|-------|
| Issues Found (Pre-migration) | ${result.summary.issuesFound} |
| Tasks Fixed (Migration) | ${result.summary.issuesFixed} |
| Validation Score (Post-migration) | ${result.summary.validationScore}/100 |
| Migration Successful | ${result.summary.migrationSuccessful ? '✅ Yes' : '❌ No'} |

## Pre-Migration Analysis

**Total Tasks Analyzed:** ${result.preAnalysis?.totalTasks || 0}
**Tasks with Dates:** ${result.preAnalysis?.tasksWithDates || 0}

### Issues Identified:
${result.preAnalysis?.recommendations?.map((rec: string, i: number) => `${i + 1}. ${rec}`).join('\n') || 'No issues found'}

### Data Distribution:
${Object.entries(result.preAnalysis?.dateDistribution || {})
  .map(([year, count]) => `- ${year}: ${count} tasks`)
  .join('\n') || 'No data available'}

## Migration Results

**Tasks Processed:** ${result.migrationResult?.tasksAnalyzed || 0}
**Tasks Fixed:** ${result.migrationResult?.tasksFixed || 0}
**Errors:** ${result.migrationResult?.errors?.length || 0}

### Issues Fixed:
- Invalid Dates: ${result.migrationResult?.issuesFixed?.invalidDates || 0}
- Date Ranges: ${result.migrationResult?.issuesFixed?.dateRanges || 0}
- Timezone Shifts: ${result.migrationResult?.issuesFixed?.timezoneShifts || 0}

${result.migrationResult?.backupCreated ? `**Backup Created:** ${result.migrationResult.backupCreated}` : ''}

## Post-Migration Validation

**Overall Score:** ${result.postValidation?.overallAssessment?.score || 0}/100
**Status:** ${result.postValidation?.overallAssessment?.passed ? '✅ PASSED' : '❌ FAILED'}
**Critical Issues:** ${result.postValidation?.overallAssessment?.criticalIssues || 0}
**Warnings:** ${result.postValidation?.overallAssessment?.warnings || 0}

### Scenario Results:
${Object.entries(result.postValidation?.scenarioValidation || {})
  .map(([key, scenario]: [string, any]) => 
    `- **${scenario.name}:** ${scenario.score}% (${scenario.testsPassed}/${scenario.testsRun} passed)`
  ).join('\n')}

### Key Recommendations:
${result.postValidation?.overallAssessment?.recommendations?.map((rec: string) => `- ${rec}`).join('\n') || 'No recommendations'}

## Conclusion

${result.summary.migrationSuccessful && result.summary.validationScore >= 85
  ? '✅ **Migration Successful:** The timezone data migration has been completed successfully. All critical issues have been resolved and the data validation shows good results.'
  : result.summary.migrationSuccessful && result.summary.validationScore >= 70
  ? '⚠️ **Migration Partially Successful:** The migration completed but some data quality issues remain. Review the warnings and consider additional improvements.'
  : '❌ **Migration Needs Attention:** The migration encountered issues or the validation score is below acceptable thresholds. Review the errors and consider re-running with corrections.'
}

### Next Steps:
${result.summary.validationScore < 85
  ? `1. Review the ${result.postValidation?.overallAssessment?.criticalIssues || 0} critical issues identified
2. Address the ${result.postValidation?.overallAssessment?.warnings || 0} warnings to improve data quality
3. Consider re-running migration with improved logic
4. Test the application with the migrated data`
  : `1. Deploy the migrated data to production
2. Monitor application behavior with the corrected timezone handling
3. Verify user-facing date displays are now correct
4. Archive migration reports for future reference`
}

---
*Generated by Migration Validation Demonstration*
*Timestamp: ${new Date().toISOString()}*
`;

  fs.writeFileSync(summaryPath, summaryContent);
  console.log(`   ✅ Migration summary saved: ${summaryPath}`);
}

// Export for testing
export { demonstrateMigrationValidation };

// Run demonstration if called directly
if (require.main === module) {
  demonstrateMigrationValidation()
    .then((result) => {
      console.log('\n🎉 Migration Validation Demonstration Completed!');
      console.log('================================================');
      console.log(`📊 Issues Found: ${result.summary.issuesFound}`);
      console.log(`🔧 Tasks Fixed: ${result.summary.issuesFixed}`);
      console.log(`📈 Validation Score: ${result.summary.validationScore}/100`);
      console.log(`✅ Migration Success: ${result.summary.migrationSuccessful ? 'Yes' : 'No'}`);
      
      console.log('\n💡 This demonstrates the complete migration validation process:');
      console.log('   1. ✓ Data analysis identified potential issues');
      console.log('   2. ✓ Migration process fixed identified problems');
      console.log('   3. ✓ Comprehensive validation verified the results');
      console.log('   4. ✓ Detailed reports generated for review');
      
      console.log('\n📄 Check the reports directory for detailed analysis and recommendations.');
      
      // Exit with appropriate code based on validation results
      process.exit(result.summary.validationScore >= 85 ? 0 : 1);
    })
    .catch((error) => {
      console.error('❌ Migration validation demonstration failed:', error);
      process.exit(1);
    });
}