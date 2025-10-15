import { execSync } from 'child_process';
import { existsSync, mkdirSync } from 'fs';
import path from 'path';

interface TestConfig {
  name: string;
  command: string;
  description: string;
}

const testSuites: TestConfig[] = [
  {
    name: 'auth',
    command: 'npx playwright test auth.spec.ts --reporter=html',
    description: 'Authentication and authorization tests'
  },
  {
    name: 'complete-workflows',
    command: 'npx playwright test complete-workflows.spec.ts --reporter=html',
    description: 'End-to-end user workflow tests'
  },
  {
    name: 'cross-browser',
    command: 'npx playwright test cross-browser.spec.ts --reporter=html',
    description: 'Cross-browser compatibility tests'
  },
  {
    name: 'responsive',
    command: 'npx playwright test responsive-design.spec.ts --reporter=html',
    description: 'Responsive design and mobile tests'
  },
  {
    name: 'mobile-pwa',
    command: 'npx playwright test mobile-pwa.spec.ts --reporter=html',
    description: 'Mobile PWA functionality tests'
  },
  {
    name: 'chatbot',
    command: 'npx playwright test chatbot.spec.ts --reporter=html',
    description: 'Chatbot interaction tests'
  },
  {
    name: 'dashboard',
    command: 'npx playwright test dashboard.spec.ts --reporter=html',
    description: 'Dashboard functionality tests'
  },
  {
    name: 'email-integration',
    command: 'npx playwright test email-integration.spec.ts --reporter=html',
    description: 'Email integration tests'
  },
  {
    name: 'ticket-management',
    command: 'npx playwright test ticket-management.spec.ts --reporter=html',
    description: 'Ticket management tests'
  }
];

const browsers = ['chromium', 'firefox', 'webkit'];
const mobileDevices = ['Mobile Chrome', 'Mobile Safari'];

async function runTestSuite(suite: TestConfig, browser?: string, device?: string) {
  console.log(`\n🧪 Running ${suite.name} tests...`);
  console.log(`📝 ${suite.description}`);
  
  let command = suite.command;
  
  if (browser) {
    command += ` --project="${browser}"`;
  }
  
  if (device) {
    command += ` --project="${device}"`;
  }
  
  try {
    execSync(command, { stdio: 'inherit' });
    console.log(`✅ ${suite.name} tests passed`);
    return true;
  } catch (error) {
    console.error(`❌ ${suite.name} tests failed`);
    return false;
  }
}

async function runAllTests() {
  console.log('🚀 Starting comprehensive E2E test suite...\n');
  
  // Ensure test results directory exists
  const resultsDir = path.join(process.cwd(), 'test-results');
  if (!existsSync(resultsDir)) {
    mkdirSync(resultsDir, { recursive: true });
  }
  
  const results = {
    passed: 0,
    failed: 0,
    total: 0
  };
  
  // Run setup tests first
  console.log('🔧 Running setup tests...');
  try {
    execSync('npx playwright test auth.setup.ts', { stdio: 'inherit' });
    console.log('✅ Setup completed successfully');
  } catch (error) {
    console.error('❌ Setup failed');
    process.exit(1);
  }
  
  // Run core functionality tests on all browsers
  const coreTests = ['auth', 'complete-workflows', 'dashboard', 'ticket-management'];
  
  for (const testName of coreTests) {
    const suite = testSuites.find(s => s.name === testName);
    if (suite) {
      for (const browser of browsers) {
        const success = await runTestSuite(suite, browser);
        results.total++;
        if (success) {
          results.passed++;
        } else {
          results.failed++;
        }
      }
    }
  }
  
  // Run mobile-specific tests
  const mobileTests = ['mobile-pwa', 'responsive'];
  
  for (const testName of mobileTests) {
    const suite = testSuites.find(s => s.name === testName);
    if (suite) {
      for (const device of mobileDevices) {
        const success = await runTestSuite(suite, undefined, device);
        results.total++;
        if (success) {
          results.passed++;
        } else {
          results.failed++;
        }
      }
    }
  }
  
  // Run specialized tests
  const specializedTests = ['cross-browser', 'chatbot', 'email-integration'];
  
  for (const testName of specializedTests) {
    const suite = testSuites.find(s => s.name === testName);
    if (suite) {
      const success = await runTestSuite(suite);
      results.total++;
      if (success) {
        results.passed++;
      } else {
        results.failed++;
      }
    }
  }
  
  // Print summary
  console.log('\n📊 Test Results Summary:');
  console.log(`✅ Passed: ${results.passed}`);
  console.log(`❌ Failed: ${results.failed}`);
  console.log(`📈 Total: ${results.total}`);
  console.log(`🎯 Success Rate: ${((results.passed / results.total) * 100).toFixed(1)}%`);
  
  if (results.failed > 0) {
    console.log('\n🔍 Check the HTML report for detailed failure information');
    process.exit(1);
  } else {
    console.log('\n🎉 All tests passed successfully!');
  }
}

async function runSmokeSuite() {
  console.log('💨 Running smoke test suite...\n');
  
  const smokeTests = [
    'npx playwright test auth.spec.ts --grep="should login successfully" --project="Desktop Chrome"',
    'npx playwright test complete-workflows.spec.ts --grep="should complete full ticket lifecycle" --project="Desktop Chrome"',
    'npx playwright test mobile-pwa.spec.ts --grep="should display mobile-optimized navigation" --project="Mobile Chrome"',
    'npx playwright test cross-browser.spec.ts --grep="should work consistently across all browsers"'
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const test of smokeTests) {
    try {
      execSync(test, { stdio: 'inherit' });
      passed++;
    } catch (error) {
      failed++;
    }
  }
  
  console.log(`\n💨 Smoke Test Results: ${passed} passed, ${failed} failed`);
  
  if (failed > 0) {
    process.exit(1);
  }
}

// Command line interface
const command = process.argv[2];

switch (command) {
  case 'all':
    runAllTests();
    break;
  case 'smoke':
    runSmokeSuite();
    break;
  case 'suite':
    const suiteName = process.argv[3];
    const suite = testSuites.find(s => s.name === suiteName);
    if (suite) {
      runTestSuite(suite);
    } else {
      console.error(`Unknown test suite: ${suiteName}`);
      console.log('Available suites:', testSuites.map(s => s.name).join(', '));
      process.exit(1);
    }
    break;
  default:
    console.log('Usage:');
    console.log('  npm run test:e2e:all     - Run all E2E tests');
    console.log('  npm run test:e2e:smoke   - Run smoke tests');
    console.log('  npm run test:e2e:suite <name> - Run specific test suite');
    console.log('\nAvailable test suites:');
    testSuites.forEach(suite => {
      console.log(`  ${suite.name.padEnd(20)} - ${suite.description}`);
    });
}

export { runAllTests, runSmokeSuite, runTestSuite, testSuites };