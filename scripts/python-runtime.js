const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const aiDir = path.join(root, 'ai-service');
const venvPython = process.platform === 'win32'
  ? path.join(aiDir, '.venv', 'Scripts', 'python.exe')
  : path.join(aiDir, '.venv', 'bin', 'python');

function findPython() {
  if (fs.existsSync(venvPython)) return { command: venvPython, prefix: [] };

  const candidates = process.env.PYTHON
    ? [{ command: process.env.PYTHON, prefix: [] }]
    : process.platform === 'win32'
      ? [{ command: 'py', prefix: ['-3.11'] }, { command: 'python', prefix: [] }]
      : [{ command: 'python3', prefix: [] }, { command: 'python', prefix: [] }];

  for (const candidate of candidates) {
    const result = spawnSync(candidate.command, [...candidate.prefix, '-c', 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    if (result.status !== 0) continue;
    const version = result.stdout.trim().split('.').map(Number);
    if (version[0] === 3 && version[1] >= 11 && version[1] <= 12) return candidate;
  }
  throw new Error('Python 3.11 or 3.12 was not found. Install one of these versions or set PYTHON to its executable path.');
}

function runPython(args, options = {}) {
  const python = findPython();
  const result = spawnSync(python.command, [...python.prefix, ...args], {
    cwd: options.cwd || aiDir,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

module.exports = { aiDir, findPython, runPython, venvPython };
