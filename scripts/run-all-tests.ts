#!/usr/bin/env ts-node

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

interface TestResults {
  unitTests: {
    passed: number;
    failed: number;
    coverage: {
      lines: number;
      functions: number;
      branches: number;
      statements: number;
    };
  };
  e2eTests: {
    passed: number;
    failed: number;
    browsers: string[];
  };
}

async function runUnitTests(): Promise<TestResults['unitTests']> {
  console.log('🧪 Running unit tests with coverage...');
  
  try {
    const output = execSync('npm run test:coverage -- --passWithNoTests --json', { 
      encoding: 'utf8',
      stdio: 'pipe'
    });
    
    const results = JSON.parse(output);
    
    return {
      passed: results.numPassedTests || 0,
      failed: results.numFailedTests || 0,
      coverage: {
        lines: results.coverageMap?.getCoverageSummary?.()?.lines?.pct || 0,
        functions: results.coverageMap?.getCoverageSummary?.()?.functions?.pct || 0,
        branches: results.coverageMap?.getCoverageSummary?.()?.branches?.pct || 0,
        statements: results.coverageMap?.getCoverageSummary?.()?.statements?.pct || 0,
      }
    };
  } catch (error) {
    console.error('Unit tests failed:', error);
    return {
      passed: 0,
      failed: 1,
      coverage: { lines: 0, functions: 0, branches: 0, statements: 0 }
    };
  }
}

async function runE2ETests(): Promise<TestResults['e2eTests']> {
  console.log('🎭 Running end-to-end tests...');
  
  try {
    const output = execSync('npx playwright test --reporter=json', { 
      encoding: 'utf8',
      stdio: 'pipe'
    });
    
    const results = JSON.parse(output);
    
    return {
      passed: results.stats?.passed || 0,
      failed: results.stats?.failed || 0,
      browsers: ['chromium', 'firefox', 'webkit', 'Mobile Chrome', 'Mobile Safari']
    };
  } catch (error) {
    console.error('E2E tests failed:', error);
    return {
      passed: 0,
      failed: 1,
      browsers: []
    };
  }
}

async function generateTestReport(results: TestResults): Promise<void> {
  const reportPath = path.join(process.cwd(), 'test-results');
  
  if (!fs.existsSync(reportPath)) {
    fs.mkdirSync(reportPath, { recursive: true });
  }
  
  const report = {
    timestamp: new Date().toISOString(),
    summary: {
      totalTests: results.unitTests.passed + results.unitTests.failed + results.e2eTests.passed + results.e2eTests.failed,
      totalPassed: results.unitTests.passed + results.e2eTests.passed,
      totalFailed: results.unitTests.failed + results.e2eTests.failed,
      coverageTarget: 90,
      coverageAchieved: Math.min(
        results.unitTests.coverage.lines,
        results.unitTests.coverage.functions,
        results.unitTests.coverage.branches,
        results.unitTests.coverage.statements
      )
    },
    unitTests: results.unitTests,
    e2eTests: results.e2eTests
  };
  
  fs.writeFileSync(
    path.join(reportPath, 'test-summary.json'),
    JSON.stringify(report, null, 2)
  );
  
  // Generate HTML report
  const htmlReport = `
<!DOCTYPE html>
<html>
<head>
    <title>Test Results Summary</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 8px; }
        .section { margin: 20px 0; padding: 15px; border: 1px solid #ddd; border-radius: 8px; }
        .success { color: #28a745; }
        .failure { color: #dc3545; }
        .warning { color: #ffc107; }
        .coverage-bar { width: 100%; height: 20px; background: #f0f0f0; border-radius: 10px; overflow: hidden; }
        .coverage-fill { height: 100%; background: linear-gradient(90deg, #dc3545 0%, #ffc107 70%, #28a745 90%); }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 8px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background-color: #f2f2f2; }
    </style>
</head>
<body>
    <div class="header">
        <h1>POWERGRID Unified Ticketing System - Test Results</h1>
        <p>Generated: ${new Date().toLocaleString()}</p>
        <p>Total Tests: ${report.summary.totalTests} | 
           Passed: <span class="success">${report.summary.totalPassed}</span> | 
           Failed: <span class="failure">${report.summary.totalFailed}</span></p>
    </div>
    
    <div class="section">
        <h2>Code Coverage Summary</h2>
        <p>Target: ${report.summary.coverageTarget}% | Achieved: ${report.summary.coverageAchieved.toFixed(1)}%</p>
        <div class="coverage-bar">
            <div class="coverage-fill" style="width: ${report.summary.coverageAchieved}%"></div>
        </div>
        
        <table>
            <tr><th>Metric</th><th>Coverage</th><th>Status</th></tr>
            <tr><td>Lines</td><td>${results.unitTests.coverage.lines.toFixed(1)}%</td><td class="${results.unitTests.coverage.lines >= 90 ? 'success' : 'failure'}">${results.unitTests.coverage.lines >= 90 ? '✓' : '✗'}</td></tr>
            <tr><td>Functions</td><td>${results.unitTests.coverage.functions.toFixed(1)}%</td><td class="${results.unitTests.coverage.functions >= 90 ? 'success' : 'failure'}">${results.unitTests.coverage.functions >= 90 ? '✓' : '✗'}</td></tr>
            <tr><td>Branches</td><td>${results.unitTests.coverage.branches.toFixed(1)}%</td><td class="${results.unitTests.coverage.branches >= 90 ? 'success' : 'failure'}">${results.unitTests.coverage.branches >= 90 ? '✓' : '✗'}</td></tr>
            <tr><td>Statements</td><td>${results.unitTests.coverage.statements.toFixed(1)}%</td><td class="${results.unitTests.coverage.statements >= 90 ? 'success' : 'failure'}">${results.unitTests.coverage.statements >= 90 ? '✓' : '✗'}</td></tr>
        </table>
    </div>
    
    <div class="section">
        <h2>Unit Tests</h2>
        <p>Passed: <span class="success">${results.unitTests.passed}</span> | Failed: <span class="failure">${results.unitTests.failed}</span></p>
    </div>
    
    <div class="section">
        <h2>End-to-End Tests</h2>
        <p>Passed: <span class="success">${results.e2eTests.passed}</span> | Failed: <span class="failure">${results.e2eTests.failed}</span></p>
        <p>Browsers Tested: ${results.e2eTests.browsers.join(', ')}</p>
    </div>
</body>
</html>`;
  
  fs.writeFileSync(
    path.join(reportPath, 'test-report.html'),
    htmlReport
  );
  
  console.log(`📊 Test report generated: ${path.join(reportPath, 'test-report.html')}`);
}

async function main(): Promise<void> {
  console.log('🚀 Starting comprehensive test suite...\n');
  
  const results: TestResults = {
    unitTests: await runUnitTests(),
    e2eTests: await runE2ETests()
  };
  
  await generateTestReport(results);
  
  console.log('\n📋 Test Summary:');
  console.log(`Unit Tests: ${results.unitTests.passed} passed, ${results.unitTests.failed} failed`);
  console.log(`E2E Tests: ${results.e2eTests.passed} passed, ${results.e2eTests.failed} failed`);
  console.log(`Coverage: Lines ${results.unitTests.coverage.lines.toFixed(1)}%, Functions ${results.unitTests.coverage.functions.toFixed(1)}%`);
  
  const coverageTarget = 90;
  const minCoverage = Math.min(
    results.unitTests.coverage.lines,
    results.unitTests.coverage.functions,
    results.unitTests.coverage.branches,
    results.unitTests.coverage.statements
  );
  
  if (minCoverage >= coverageTarget) {
    console.log(`✅ Coverage target of ${coverageTarget}% achieved!`);
  } else {
    console.log(`❌ Coverage target of ${coverageTarget}% not met. Current: ${minCoverage.toFixed(1)}%`);
  }
  
  const totalFailed = results.unitTests.failed + results.e2eTests.failed;
  if (totalFailed > 0) {
    console.log(`❌ ${totalFailed} tests failed`);
    process.exit(1);
  } else {
    console.log('✅ All tests passed!');
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('Test runner failed:', error);
    process.exit(1);
  });
}

export { runUnitTests, runE2ETests, generateTestReport };