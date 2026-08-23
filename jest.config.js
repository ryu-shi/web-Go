/** @type {import('jest').Config} */
module.exports = {
    clearMocks: true,
    collectCoverageFrom: [
        'server/**/*.js',
        '!server/server.js',
        '!server/db.js'
    ],
    coverageProvider: 'v8',
    testEnvironment: 'node',
    testMatch: ['<rootDir>/tests/**/*.test.js']
};
