// jest.config.js
module.exports = {
    testEnvironment: 'node',
    collectCoverageFrom: [
      'src/**/*.js',
      '!src/migrations/**',
      '!src/seeders/**',
      '!src/config/**',
    ],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov', 'html'],
    testMatch: [
      'tests/**/*.test.js',
      'tests/**/*.spec.js',
    ],
    setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
    verbose: true,
  };