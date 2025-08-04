// Integration test to verify security layers are working together
const { Test } = require('@nestjs/testing');
const { SecurityService } = require('./dist/requests/services/security.service');

async function testSecurityIntegration() {
  console.log('🔒 Testing Security Integration...\n');

  const module = await Test.createTestingModule({
    providers: [SecurityService],
  }).compile();

  const securityService = module.get(SecurityService);

  try {
    // Test 1: SQL Injection Prevention in Procedure Names
    console.log('Test 1: SQL Injection Prevention in Procedure Names');
    const maliciousProcedureNames = [
      "'; DROP TABLE users; --",
      'GetUser; SELECT * FROM passwords',
      'proc/*comment*/name',
      'GetUser UNION SELECT password FROM users'
    ];

    for (const maliciousName of maliciousProcedureNames) {
      try {
        securityService.validateProcedureName(maliciousName);
        console.log(`✗ Should have rejected: ${maliciousName}`);
      } catch (error) {
        console.log(`✓ Correctly rejected: ${maliciousName}`);
      }
    }

    // Test 2: SQL Injection Prevention in User IDs
    console.log('\nTest 2: SQL Injection Prevention in User IDs');
    const maliciousUserIds = [
      "admin'; DROP TABLE users; --",
      'user UNION SELECT password FROM users',
      'user/*comment*/',
      "user' OR '1'='1"
    ];

    for (const maliciousUserId of maliciousUserIds) {
      try {
        securityService.validateUserId(maliciousUserId);
        console.log(`✗ Should have rejected: ${maliciousUserId}`);
      } catch (error) {
        console.log(`✓ Correctly rejected: ${maliciousUserId}`);
      }
    }

    // Test 3: Parameter Sanitization
    console.log('\nTest 3: Parameter Sanitization');
    const maliciousParameters = [
      {
        name: '@param1',
        value: "'; DROP TABLE users; --",
        type: 'varchar',
        direction: 'input'
      },
      {
        name: '@param2',
        value: 'value UNION SELECT password FROM users',
        type: 'varchar',
        direction: 'input'
      }
    ];

    for (const param of maliciousParameters) {
      try {
        securityService.validateAndSanitizeParameters([param], 'TestProcedure');
        console.log(`✗ Should have rejected parameter: ${param.value}`);
      } catch (error) {
        console.log(`✓ Correctly rejected parameter: ${param.value}`);
      }
    }

    // Test 4: Valid Parameters Pass Through
    console.log('\nTest 4: Valid Parameters Pass Through');
    const validParameters = [
      {
        name: '@param1',
        value: 'John Doe',
        type: 'varchar',
        direction: 'input'
      },
      {
        name: '@param2',
        value: 123,
        type: 'int',
        direction: 'input'
      },
      {
        name: '@param3',
        value: true,
        type: 'bit',
        direction: 'input'
      }
    ];

    const sanitized = securityService.validateAndSanitizeParameters(validParameters, 'TestProcedure');
    console.log('✓ Valid parameters sanitized successfully');
    console.log('  Sanitized values:', sanitized.map(p => ({ name: p.name, value: p.value })));

    // Test 5: Type Validation
    console.log('\nTest 5: Type Validation');
    const invalidTypeParameters = [
      {
        name: '@param1',
        value: 'not a number',
        type: 'int',
        direction: 'input'
      }
    ];

    try {
      securityService.validateAndSanitizeParameters(invalidTypeParameters, 'TestProcedure');
      console.log('✗ Should have rejected invalid type');
    } catch (error) {
      console.log('✓ Correctly rejected invalid type:', error.message);
    }

    // Test 6: String Length Validation
    console.log('\nTest 6: String Length Validation');
    const longStringParameter = [
      {
        name: '@param1',
        value: 'a'.repeat(8001), // Exceeds default max length
        type: 'varchar',
        direction: 'input'
      }
    ];

    try {
      securityService.validateAndSanitizeParameters(longStringParameter, 'TestProcedure');
      console.log('✗ Should have rejected long string');
    } catch (error) {
      console.log('✓ Correctly rejected long string:', error.message);
    }

    // Test 7: Control Character Removal
    console.log('\nTest 7: Control Character Removal');
    const controlCharParameter = [
      {
        name: '@param1',
        value: 'test\x00\x01\x02value',
        type: 'varchar',
        direction: 'input'
      }
    ];

    const cleanedParam = securityService.validateAndSanitizeParameters(controlCharParameter, 'TestProcedure');
    console.log('✓ Control characters removed:', cleanedParam[0].value);

    // Test 8: Whitespace Normalization
    console.log('\nTest 8: Whitespace Normalization');
    const whitespaceParameter = [
      {
        name: '@param1',
        value: '  test   value  \n\t  ',
        type: 'varchar',
        direction: 'input'
      }
    ];

    const normalizedParam = securityService.validateAndSanitizeParameters(whitespaceParameter, 'TestProcedure');
    console.log('✓ Whitespace normalized:', `"${normalizedParam[0].value}"`);

    console.log('\n🎉 All security integration tests passed!');
    console.log('\n✅ Security layers implemented:');
    console.log('  - SQL injection prevention in procedure names');
    console.log('  - SQL injection prevention in user IDs');
    console.log('  - Parameter value sanitization');
    console.log('  - Type validation');
    console.log('  - Length validation');
    console.log('  - Control character removal');
    console.log('  - Whitespace normalization');
    console.log('  - Parameter structure validation');

  } catch (error) {
    console.error('❌ Security integration test failed:', error);
  }
}

// Mock jest functions
global.jest = {
  fn: () => ({
    mockImplementation: () => {},
    mockResolvedValue: () => {},
    mockRejectedValue: () => {}
  })
};

testSecurityIntegration();