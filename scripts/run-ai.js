const { runPython } = require('./python-runtime');

try {
  runPython(['-m', 'flask', '--app', 'app', 'run', '--host', '0.0.0.0', '--port', process.env.AI_PORT || '5001']);
} catch (error) {
  console.error(`Could not start the AI service: ${error.message}`);
  process.exitCode = 1;
}
