import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const win = process.platform === 'win32'
const python = path.resolve('.venv', win ? 'Scripts/python.exe' : 'bin/python')
function run(exe, args, quiet = false) {
  const result = spawnSync(exe, args, { stdio: quiet ? 'ignore' : 'inherit', windowsHide: true })
  if (result.status === 0) return true
  if (quiet) return false
  console.error(
    'Could not set up the local preview engine. Check Python 3.12 and your network connection.',
  )
  process.exit(1)
}
const uv = run('uv', ['--version'], true)
if (!existsSync(python)) {
  if (uv) run('uv', ['venv', '.venv', '--python', '3.12'])
  else {
    const options = win ? [['py', '-3.12'], ['python']] : [['python3.12'], ['python3']]
    const py = options.find(([exe, ...args]) =>
      run(exe, [...args, '-c', 'import sys; assert sys.version_info[:2] == (3,12)'], true),
    )
    if (!py) {
      console.error('Install Python 3.12 or uv first.')
      process.exit(1)
    }
    run(py[0], [...py.slice(1), '-m', 'venv', '.venv'])
  }
}
if (uv) run('uv', ['pip', 'install', '--python', python, '-r', 'vision/requirements.txt'])
else run(python, ['-m', 'pip', 'install', '-r', 'vision/requirements.txt'])
run(python, ['-c', 'import vision.app; print("CutSync vision dependencies ready.")'])
