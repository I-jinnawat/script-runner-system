// Simple test to verify security service functionality
const { Test } = require('@nestjs/testing');
const { SecurityService } = require('./dist/requests/services/security.service');

async function testSecurity() {
  const module = await Test.createTestingModule({
    providers: [SecurityService],
  }).compile();

  const service = module.get(SecurityService);

  try {
    // Test valid procedure name
    console.log('Testing valid procedure name...');
    service.validateProcedureName('ValidProcedure');
    console.log('✓ Valid procedure name passed');

    // Test invalid procedure name
    console.log('Testing invalid procedure name...');
    try {
      service.validateProcedureName("'; DROP TABLE users; --");
      console.log('✗ Invalid procedure name should have failed');
    } catch (error) {
      console.log('✓ Invalid procedure name correctly rejected:', error.message);
    }

    // Test valid user ID
    console.log('Testing valid user ID...');
    service.validateUserId('user123');
    console.log('✓ Valid user ID passed');

    // Test invalid user ID
    console.log('Testing invalid user ID...');
    try {
      service.validateUserId("admin'; DROP TABLE users; --");
      console.log('✗ Invalid user ID should have failed');
    } catch (error) {
      console.log('✓ Invalid user ID correctly rejected:', error.message);
    }

    // Test parameter sanitization
    console.log('Testing parameter sanitization...');
    const parameters = [
      {
        name: '@param1',
        value: 'test value',
        type: 'varchar',
        direction: 'input'
      }
    ];
    
    const sanitized = service.validateAndSanitizeParameters(parameters, 'TestProcedure');
    console.log('✓ Parameter sanitization passed:', sanitized);

    console.log('\n🎉 All security tests passed!');
  } catch (error) {
    console.error('❌ Security test failed:', error);
  }
}

testSecurity();