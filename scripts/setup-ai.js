const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { aiDir, findPython, runPython, venvPython } = require('./python-runtime');

try {
  if (!fs.existsSync(venvPython)) {
    const python = findPython();
    const result = spawnSync(python.command, [...python.prefix, '-m', 'venv', '.venv'], {
      cwd: aiDir,
      stdio: 'inherit',
      windowsHide: true,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
  }

  console.log('Installing the AI service packages…');
  runPython(['-m', 'pip', 'install', '--upgrade', 'pip']);
  runPython(['-m', 'pip', 'install', '-r', 'requirements.txt']);
  console.log('Downloading the image model and labels…');
  runPython(['download_model.py']);
  console.log('AI service is ready.');
} catch (error) {
  console.error(`AI setup failed: ${error.message}`);
  process.exitCode = 1;
}
