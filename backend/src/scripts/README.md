# Timezone Data Migration Tools

This directory contains scripts for analyzing and migrating timezone-related data issues in the task management system.

## Overview

The timezone fix implementation changed how dates are handled between the frontend and backend. These migration tools help identify and correct any existing data that may have been affected by previous timezone conversion issues.

## Scripts

### 1. Analysis Script (`analyzeTimezoneData.ts`)

Analyzes existing task dates for potential timezone-related issues.

**Usage:**
```bash
npm run migrate:analyze
```

**What it does:**
- Examines all tasks in the database
- Identifies invalid dates, suspicious date ranges, and potential timezone shifts
- Generates a detailed report of findings
- Provides recommendations for data correction

**Output:**
- Console report with summary statistics
- JSON report saved to `backend/reports/timezone-analysis-YYYY-MM-DD.json`

### 2. Migration Script (`migrateTimezoneData.ts`)

Corrects identified timezone-related data issues with safety features.

**Usage:**
```bash
# Dry run (recommended first)
npm run migrate:timezone -- --dry-run

# Live migration
npm run migrate:timezone

# Custom options
npm run migrate:timezone -- --no-backup --timezone=America/New_York
```

**Options:**
- `--dry-run`: Preview changes without modifying data
- `--no-backup`: Skip backup creation (not recommended)
- `--no-fix-invalid`: Skip fixing invalid dates
- `--no-fix-ranges`: Skip fixing date range issues
- `--no-fix-shifts`: Skip fixing timezone shift issues
- `--timezone=TIMEZONE`: Set default timezone for conversions

**What it does:**
- Creates backup before migration (unless disabled)
- Fixes invalid date formats
- Corrects reversed date ranges (end before start)
- Adjusts dates that appear to be timezone-shifted
- Provides detailed logging of all changes

### 3. Validation Script (`validateMigratedData.ts`)

Validates data integrity after migration.

**Usage:**
```bash
npm run migrate:validate
```

**What it does:**
- Validates all date formats are correct
- Checks date range consistency
- Verifies timezone handling compliance
- Tests data consistency across different timezones
- Generates comprehensive validation report

**Output:**
- Console validation summary
- JSON report saved to `backend/reports/validation-report-YYYY-MM-DD.json`

### 4. Migration Runner (`runMigration.ts`)

Orchestrates the complete migration process with interactive prompts.

**Usage:**
```bash
# Interactive migration (recommended)
npm run migrate:timezone

# Analysis only
npm run migrate:timezone -- --analysis-only

# Validation only
npm run migrate:timezone -- --validation-only
```

**Process:**
1. Pre-migration analysis
2. Interactive configuration
3. Migration execution
4. Post-migration validation
5. Comprehensive reporting

### 5. Rollback Script (`rollbackMigration.ts`)

Provides safe rollback functionality for timezone migrations.

**Usage:**
```bash
# Rollback using latest rollback data
npm run rollback:timezone

# Dry run rollback
npm run rollback:timezone -- --dry-run

# Use specific backup file
npm run rollback:timezone -- --backup-file ./backups/backup-tasks-2024-12-30.json

# Use specific rollback data file
npm run rollback:timezone -- --rollback-file ./backups/rollback-data-2024-12-30.json

# List available backup files
npm run rollback:timezone -- --list-backups

# Confirm each task individually
npm run rollback:timezone -- --confirm-each
```

**Options:**
- `--dry-run`: Preview rollback without making changes
- `--backup-file <path>`: Use specific backup file for rollback
- `--rollback-file <path>`: Use specific rollback data file
- `--confirm-each`: Confirm each task rollback individually
- `--list-backups`: List available backup files

**What it does:**
- Restores task dates to their pre-migration values
- Supports rollback from backup files or rollback data files
- Provides interactive confirmation for safety
- Validates rollback operations
- Generates detailed rollback reports

## Migration Process

### Recommended Workflow

1. **Analysis Phase**
   ```bash
   npm run migrate:analyze
   ```
   Review the analysis report to understand what issues exist.

2. **Dry Run**
   ```bash
   npm run migrate:timezone -- --dry-run
   ```
   See what changes would be made without modifying data.

3. **Backup & Migrate**
   ```bash
   npm run migrate:timezone
   ```
   Follow interactive prompts to configure and execute migration.

4. **Validation**
   ```bash
   npm run migrate:validate
   ```
   Verify that migration was successful and data is correct.

### Safety Features

- **Automatic Backups**: Creates JSON backup of all tasks before migration
- **Dry Run Mode**: Preview all changes before execution
- **Interactive Confirmation**: Requires explicit confirmation for live migrations
- **Rollback Instructions**: Provides clear rollback procedures
- **Comprehensive Logging**: Detailed logs of all operations and changes

## Common Issues Addressed

### 1. Invalid Date Formats
- **Problem**: Dates stored as invalid Date objects
- **Solution**: Replace with valid dates based on creation timestamp

### 2. Reversed Date Ranges
- **Problem**: End dates before start dates
- **Solution**: Swap dates or correct based on context

### 3. Timezone Shift Issues
- **Problem**: Dates shifted by ~1 day due to timezone conversion
- **Solution**: Adjust dates to preserve user's intended date

### 4. Data Consistency Issues
- **Problem**: Inconsistencies between creation and task dates
- **Solution**: Validate and correct based on business logic

## Reports and Logs

All scripts generate detailed reports saved to `backend/reports/`:

- `timezone-analysis-YYYY-MM-DD.json`: Analysis results
- `migration-report-YYYY-MM-DD.json`: Migration execution details
- `validation-report-YYYY-MM-DD.json`: Post-migration validation

## Rollback Procedures

If migration causes issues, multiple rollback options are available:

### 1. Automatic Rollback Data
The migration script automatically saves rollback data for each modified task:
```bash
# Rollback using latest rollback data
npm run rollback:timezone

# Preview rollback changes
npm run rollback:timezone -- --dry-run
```

### 2. Backup File Restoration
```bash
# Use specific backup file
npm run rollback:timezone -- --backup-file ./backups/backup-tasks-2024-12-30.json

# List available backups
npm run rollback:timezone -- --list-backups
```

### 3. Manual Database Restore
- Use your database backup/restore procedures
- Restore from the JSON backup created during migration
- Use validation reports to identify and fix specific issues

### 4. Selective Rollback
```bash
# Confirm each task individually
npm run rollback:timezone -- --confirm-each
```

### Rollback Safety Features
- **Dry Run Mode**: Preview rollback changes before execution
- **Interactive Confirmation**: Requires explicit confirmation
- **Task-by-Task Confirmation**: Option to confirm each rollback individually
- **Automatic Detection**: Finds latest rollback data automatically
- **Comprehensive Logging**: Detailed logs of rollback operations

## Requirements Addressed

This migration toolset addresses the following requirements:

- **5.1**: Analyze existing task dates for timezone-related issues
- **5.2**: Identify tasks with incorrect dates due to timezone conversion
- **5.3**: Provide safe migration with validation and rollback
- **5.4**: Generate comprehensive reports of data issues and corrections
- **5.5**: Ensure data integrity after timezone fix implementation

## Troubleshooting

### Common Issues

1. **Permission Errors**
   - Ensure database connection is properly configured
   - Check that user has read/write permissions

2. **Memory Issues with Large Datasets**
   - Scripts process data in batches
   - Monitor memory usage during migration

3. **Timezone Detection Issues**
   - Scripts fall back to UTC for invalid timezones
   - Check IANA timezone string validity

### Getting Help

1. Run with `--help` flag for usage information
2. Check generated reports for detailed error information
3. Review console logs for specific error messages
4. Ensure all dependencies are installed: `npm install`

## Development

### Adding New Migration Logic

1. Extend the `TimezoneMigrator` class in `migrateTimezoneData.ts`
2. Add new validation rules in `validateMigratedData.ts`
3. Update analysis patterns in `analyzeTimezoneData.ts`
4. Test thoroughly with dry-run mode

### Testing

```bash
# Run existing tests
npm test

# Test migration scripts (dry-run)
npm run migrate:timezone -- --dry-run
```

## Security Considerations

- Scripts require database access - ensure secure connection
- Backups contain sensitive data - store securely
- Validate all inputs and handle errors gracefully
- Log operations for audit trail