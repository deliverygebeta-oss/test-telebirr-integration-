/**
 * Convenience launcher: starts the mock Telebirr gateway and the test
 * backend in one process (two HTTP servers, two ports) so you only need
 * one command for local testing.
 */
require("dotenv").config();
const { app: mockApp } = require("../mock-telebirr/server");
const { createApp } = require("../src/server");
const config = require("../src/config");

mockApp.listen(config.MOCK_TELEBIRR_PORT, () => {
  console.log(`Mock Telebirr gateway on http://localhost:${config.MOCK_TELEBIRR_PORT}`);
});

createApp().listen(config.BACKEND_PORT, () => {
  console.log(`Backend (merchant server) on http://localhost:${config.BACKEND_PORT}`);
  console.log(`Open the web test client:  http://localhost:${config.BACKEND_PORT}/`);
});
