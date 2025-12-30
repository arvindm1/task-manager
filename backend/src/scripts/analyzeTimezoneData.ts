#!/usr/bin/env ts-node

/**
 * Data Analysis Script for Timezone-Related Issues
 * 
 * This script analyzes existing task dates for potential timezone-related issues
 * that may have occurred before the timezone fix was implemented.
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5
 */

import { PrismaClient } from '@prisma/client';
import { format, parseISO, isValid } from 'date-fns';
import { zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz';

const prisma = new PrismaClient();

interface AnalysisResult {
  totalTasks: number;
  tasksWithDates: number;
  potentialIssues: {
    invalidDates: number;
    suspiciousDateRanges: number;
    weekendOnlyTasks: number;
    futureDatesCount: number;
  };
  dateDistribution: {
    [year: string]: number;
  };
  recommendations: string[];
}

async function analyzeTimezoneData(): Promise<AnalysisResult> {
  console.log('🔍 Starting timezone data analysis...');
  
  try {
    // Fetch all tasks with their dates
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

    console.log(`📊 Found ${tasks.length} tasks to analyze`);

    const result: AnalysisResult = {
      totalTasks: tasks.length,
      tasksWithDates: 0,
      potentialIssues: {
        invalidDates: 0,
        suspiciousDateRanges: 0,
        weekendOnlyTasks: 0,
        futureDatesCount: 0,
      },
      dateDistribution: {},
      recommendations: [],
    };

    const now = new Date();
    const suspiciousPatterns: Array<{
      taskId: string;
      issue: string;
      details: string;
    }> = [];

    for (const task of tasks) {
      if (task.startDate) {
        result.tasksWithDates++;

        // Check for invalid dates
        if (!isValid(task.startDate)) {
          result.potentialIssues.invalidDates++;
          suspiciousPatterns.push({
            taskId: task.id,
            issue: 'Invalid start date',
            details: `Start date: ${task.startDate}`,
          });
          continue;
        }

        // Check date distribution by year
        const year = task.startDate.getFullYear().toString();
        result.dateDistribution[year] = (result.dateDistribution[year] || 0) + 1;

        // Check for suspicious date ranges (end date before start date)
        if (task.endDate) {
          if (!isValid(task.endDate)) {
            result.potentialIssues.invalidDates++;
            suspiciousPatterns.push({
              taskId: task.id,
              issue: 'Invalid end date',
              details: `End date: ${task.endDate}`,
            });
            continue;
          }

          if (task.endDate < task.startDate) {
            result.potentialIssues.suspiciousDateRanges++;
            suspiciousPatterns.push({
              taskId: task.id,
              issue: 'End date before start date',
              details: `Start: ${format(task.startDate, 'yyyy-MM-dd')}, End: ${format(task.endDate, 'yyyy-MM-dd')}`,
            });
          }
        }

        // Check for weekend-only patterns (might indicate timezone shift issues)
        const dayOfWeek = task.startDate.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          result.potentialIssues.weekendOnlyTasks++;
        }

        // Check for future dates that might be incorrectly shifted
        if (task.startDate > now) {
          result.potentialIssues.futureDatesCount++;
        }

        // Look for patterns that might indicate timezone conversion issues
        // Check if created date and start date have suspicious relationships
        const createdDate = new Date(task.createdAt);
        const startDate = new Date(task.startDate);
        
        // If start date is exactly one day before creation date, it might be a timezone issue
        const dayDifference = Math.abs(startDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24);
        if (dayDifference >= 0.9 && dayDifference <= 1.1 && startDate < createdDate) {
          suspiciousPatterns.push({
            taskId: task.id,
            issue: 'Potential timezone shift',
            details: `Start date (${format(startDate, 'yyyy-MM-dd')}) is ~1 day before creation (${format(createdDate, 'yyyy-MM-dd HH:mm')})`,
          });
        }
      }
    }

    // Generate recommendations based on analysis
    if (result.potentialIssues.invalidDates > 0) {
      result.recommendations.push(
        `Found ${result.potentialIssues.invalidDates} tasks with invalid dates that need correction`
      );
    }

    if (result.potentialIssues.suspiciousDateRanges > 0) {
      result.recommendations.push(
        `Found ${result.potentialIssues.suspiciousDateRanges} tasks with end dates before start dates`
      );
    }

    if (suspiciousPatterns.length > 0) {
      result.recommendations.push(
        `Found ${suspiciousPatterns.length} tasks with potential timezone-related issues`
      );
    }

    const weekendPercentage = (result.potentialIssues.weekendOnlyTasks / result.tasksWithDates) * 100;
    if (weekendPercentage > 30) {
      result.recommendations.push(
        `High percentage of weekend tasks (${weekendPercentage.toFixed(1)}%) may indicate timezone shift issues`
      );
    }

    // Log detailed findings
    console.log('\n📋 Analysis Results:');
    console.log(`Total tasks: ${result.totalTasks}`);
    console.log(`Tasks with dates: ${result.tasksWithDates}`);
    console.log(`Invalid dates: ${result.potentialIssues.invalidDates}`);
    console.log(`Suspicious date ranges: ${result.potentialIssues.suspiciousDateRanges}`);
    console.log(`Weekend tasks: ${result.potentialIssues.weekendOnlyTasks} (${weekendPercentage.toFixed(1)}%)`);
    console.log(`Future dates: ${result.potentialIssues.futureDatesCount}`);

    console.log('\n📅 Date Distribution by Year:');
    Object.entries(result.dateDistribution)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([year, count]) => {
        console.log(`  ${year}: ${count} tasks`);
      });

    if (suspiciousPatterns.length > 0) {
      console.log('\n⚠️  Suspicious Patterns Found:');
      suspiciousPatterns.slice(0, 10).forEach((pattern, index) => {
        console.log(`  ${index + 1}. Task ${pattern.taskId}: ${pattern.issue}`);
        console.log(`     ${pattern.details}`);
      });
      
      if (suspiciousPatterns.length > 10) {
        console.log(`     ... and ${suspiciousPatterns.length - 10} more`);
      }
    }

    console.log('\n💡 Recommendations:');
    if (result.recommendations.length === 0) {
      console.log('  ✅ No significant timezone-related issues detected');
    } else {
      result.recommendations.forEach((rec, index) => {
        console.log(`  ${index + 1}. ${rec}`);
      });
    }

    return result;

  } catch (error) {
    console.error('❌ Error during analysis:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Export for use in migration script
export { analyzeTimezoneData };

// Run analysis if called directly
if (require.main === module) {
  analyzeTimezoneData()
    .then((result) => {
      console.log('\n✅ Analysis completed successfully');
      
      // Write results to file for reference
      const fs = require('fs');
      const path = require('path');
      
      const reportPath = path.join(__dirname, '../../reports');
      if (!fs.existsSync(reportPath)) {
        fs.mkdirSync(reportPath, { recursive: true });
      }
      
      const reportFile = path.join(reportPath, `timezone-analysis-${new Date().toISOString().split('T')[0]}.json`);
      fs.writeFileSync(reportFile, JSON.stringify(result, null, 2));
      
      console.log(`📄 Detailed report saved to: ${reportFile}`);
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Analysis failed:', error);
      process.exit(1);
    });
}