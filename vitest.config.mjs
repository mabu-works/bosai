// Unit tests for the pure logic only (no browser, no network).
// The test script pins TZ=Asia/Tokyo because several conversions are JST-based.
export default {
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
};
