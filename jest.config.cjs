/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  testMatch: [
    "<rootDir>/src/lib/tests/**/*.test.ts",
    "<rootDir>/src/tests/**/*.test.ts",
  ],
  transform: {
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.test.json",
      },
    ],
  },
  moduleNameMapper: {
    "^lib$": "<rootDir>/src/lib/index.ts",
    "^lib/(.*)$": "<rootDir>/src/lib/$1",
    "^components/(.*)$": "<rootDir>/src/components/$1",
    "^pages-lib/(.*)$": "<rootDir>/src/pages/lib/$1",
  },
  collectCoverageFrom: [
    "src/lib/**/*.ts",
    "src/pages/lib/**/*.ts",
    "!src/lib/**/*.test.ts",
    "!src/tests/**",
    "!src/lib/generated/**",
    "!src/lib/i18n/*.generated.ts",
    "!src/lib/IntegratedDynamicsClasses/registries/registry.ts",
    "!src/pages/lib/visualTransformerHelpers.ts",
  ],
  coverageReporters: ["lcov", "json-summary"],
  coverageDirectory: "coverage",
};
