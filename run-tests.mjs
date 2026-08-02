#!/usr/bin/env node
/**
 * run-tests.mjs
 *
 * Runs the same unit tests as test.html, but from the command line with
 *
 * How it works: test.html's <script type="module"> block contains pure
 * JS logic (import the modules, run assertions, build a `results` array)
 * plus a small amount of DOM rendering at the very end to draw the results
 * on the page. This script extracts that block, stubs out just enough of
 * `document` for the rendering code to run without crashing, executes it,
 * and prints a pass/fail summary to the terminal.
 *
 * Usage:
 *   node run-tests.mjs
 *
 * Exit code is 0 if all tests pass, 1 if any test fails (so it also works
 * as a CI check, e.g. in a GitHub Actions workflow).
 */

import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEST_HTML_PATH = join(__dirname, 'test.html');
const TMP_SCRIPT_PATH = join(__dirname, '.run-tests.tmp.mjs');

function extractModuleScript(html) {
    const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
    if (!match) {
        throw new Error('Could not find <script type="module"> block in test.html');
    }
    return match[1];
}

// Minimal DOM stub — just enough for the rendering code at the end of
// test.html's script to run without throwing. We don't care about the
// actual HTML it produces; we only care about the pass/fail counts,
// which are captured via the appended code below.
const documentStub = `
globalThis.document = {
    getElementById: () => ({ style: {}, innerHTML: '', classList: { add(){}, remove(){}, toggle(){} } }),
    querySelectorAll: () => [],
    createElement: () => ({ classList: { add(){}, remove(){} }, addEventListener(){}, style: {} }),
    addEventListener: () => {},
};
`;

const summaryFooter = `
const __failed = results.filter(r => !r.group && r.pass === false);
console.log('');
console.log('='.repeat(50));
console.log(\`\${totalPass} passed, \${totalFail} failed, \${totalPass + totalFail} total\`);
if (__failed.length) {
    console.log('');
    console.log('Failures:');
    for (const r of __failed) {
        console.log(\`  ✗ \${r.name}\${r.detail ? ' — ' + r.detail : ''}\`);
    }
}
console.log('='.repeat(50));
process.exitCode = totalFail > 0 ? 1 : 0;
`;

try {
    const html = readFileSync(TEST_HTML_PATH, 'utf8');
    const scriptBody = extractModuleScript(html);
    const fullScript = documentStub + scriptBody + summaryFooter;

    writeFileSync(TMP_SCRIPT_PATH, fullScript);

    const { execSync } = await import('child_process');
    execSync(`node "${TMP_SCRIPT_PATH}"`, { stdio: 'inherit', cwd: __dirname });
} catch (err) {
    if (err.status !== undefined) {
        // Propagate the child process's exit code (test failures)
        process.exitCode = err.status;
    } else {
        console.error('Error running tests:', err.message);
        process.exitCode = 1;
    }
} finally {
    try { unlinkSync(TMP_SCRIPT_PATH); } catch {}
}
