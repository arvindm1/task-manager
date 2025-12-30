#!/usr/bin/env ts-node

/**
 * Test Data Creation Script for Migration Validation
 * 
 * This script creates sample test data to demonstrate and validate
 * the migration process and timezone handling.
 */

import { PrismaClient } from '@prisma/client';
import { addDays, subDays, format } from 'date-fns';

const prisma = new PrismaClient();

interface TestScenario {
  description: string;
  startDate: Date;
  endDate?: Date;
  expectedIssue?: string;
}

async function createTestData(): Promise<void> {
  console.log('🧪 Creating test data for migration validation...');

  try {
    // Clear existing test data
    await prisma.task.deleteMany({
      where: {
        description: {
          startsWith: '[TEST]'
        }
      }
    });

    const now = new Date();
    const testScenarios: TestScenario[] = [
      // Normal cases
      {
        description: '[TEST] Normal task with valid dates',
        startDate: new Date('2024-12-15T00:00:00.000Z'),
        endDate: new Date('2024-12-20T00:00:00.000Z'),
      },
      {
        description: '[TEST] Task with only start date',
        startDate: new Date('2024-12-10T00:00:00.000Z'),
      },
      
      // Timezone shift scenarios (simulating the original problem)
      {
        description: '[TEST] Task with timezone shift issue (EST)',
        startDate: new Date('2024-12-14T05:00:00.000Z'), // 5 hours off (EST timezone shift)
        expectedIssue: 'timezone-shift'
      },
      {
        description: '[TEST] Task with timezone shift issue (PST)',
        startDate: new Date('2024-12-14T08:00:00.000Z'), // 8 hours off (PST timezone shift)
        expectedIssue: 'timezone-shift'
      },
      
      // Edge cases
      {
        description: '[TEST] Leap year date (Feb 29)',
        startDate: new Date('2024-02-29T00:00:00.000Z'),
      },
      {
        description: '[TEST] DST transition date (Spring)',
        startDate: new Date('2024-03-10T00:00:00.000Z'),
      },
      {
        description: '[TEST] DST transition date (Fall)',
        startDate: new Date('2024-11-03T00:00:00.000Z'),
      },
      {
        description: '[TEST] Year boundary (New Year)',
        startDate: new Date('2024-01-01T00:00:00.000Z'),
      },
      {
        description: '[TEST] Year boundary (New Year Eve)',
        startDate: new Date('2024-12-31T00:00:00.000Z'),
      },
      
      // Problem cases (to test validation)
      {
        description: '[TEST] Task with reversed dates',
        startDate: new Date('2024-12-20T00:00:00.000Z'),
        endDate: new Date('2024-12-15T00:00:00.000Z'), // End before start
        expectedIssue: 'date-range'
      },
      {
        description: '[TEST] Task with time components',
        startDate: new Date('2024-12-15T14:30:45.123Z'), // Has time component
        expectedIssue: 'time-component'
      },
      
      // Cross-timezone consistency tests
      {
        description: '[TEST] Task created in different timezone context',
        startDate: new Date('2024-12-15T12:00:00.000Z'), // Noon UTC
      },
      
      // Historical dates
      {
        description: '[TEST] Historical task (old date)',
        startDate: new Date('2023-06-15T00:00:00.000Z'),
      },
      
      // Future dates
      {
        description: '[TEST] Future task',
        startDate: addDays(now, 30),
      },
    ];

    console.log(`📝 Creating ${testScenarios.length} test tasks...`);

    for (const scenario of testScenarios) {
      try {
        await prisma.task.create({
          data: {
            description: scenario.description,
            startDate: scenario.startDate,
            endDate: scenario.endDate,
            progress: Math.floor(Math.random() * 101), // Random progress 0-100
            status: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'][Math.floor(Math.random() * 3)],
          },
        });
        
        console.log(`   ✓ Created: ${scenario.description}`);
        if (scenario.expectedIssue) {
          console.log(`     Expected issue: ${scenario.expectedIssue}`);
        }
      } catch (error) {
        console.error(`   ❌ Failed to create: ${scenario.description}`, error);
      }
    }

    // Create some additional realistic tasks
    const realisticTasks = [
      'Complete project documentation',
      'Review code changes',
      'Update user interface',
      'Fix timezone handling bug',
      'Implement new feature',
      'Write unit tests',
      'Deploy to production',
      'Update dependencies',
    ];

    console.log('\n📋 Creating realistic tasks...');
    
    for (let i = 0; i < realisticTasks.length; i++) {
      const startDate = subDays(now, Math.floor(Math.random() * 30)); // Random date in last 30 days
      const endDate = Math.random() > 0.3 ? addDays(startDate, Math.floor(Math.random() * 14) + 1) : undefined;
      
      await prisma.task.create({
        data: {
          description: realisticTasks[i],
          startDate,
          endDate,
          progress: Math.floor(Math.random() * 101),
          status: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'][Math.floor(Math.random() * 3)],
        },
      });
      
      console.log(`   ✓ Created: ${realisticTasks[i]}`);
    }

    const totalTasks = await prisma.task.count();
    console.log(`\n✅ Test data creation completed! Total tasks: ${totalTasks}`);
    
  } catch (error) {
    console.error('❌ Failed to create test data:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run if called directly
if (require.main === module) {
  createTestData()
    .then(() => {
      console.log('\n🎉 Test data ready for migration validation!');
      console.log('💡 You can now run the migration and validation scripts to test the process.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Test data creation failed:', error);
      process.exit(1);
    });
}

export { createTestData };