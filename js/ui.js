/**
 * IEEE 754 Simulator — UI Controller
 * 
 * Handles DOM interactions, tab switching, form submissions,
 * and result rendering for all three simulator sections.
 * 
 * @module ui
 */

import { decimalToIEEE754, hexToIEEE754 } from './ieee754.js';
import { roundAllMethods } from './rounding.js';
import { addIEEE754, multiplyIEEE754 } from './arithmetic.js';

// ==================== Initialization ====================

document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    initConverter();
    initRounding();
    initArithmetic();
});

// ==================== Tab Navigation ====================

/**
 * Wire up click handlers for the three top-level tabs (Converter,
 * Rounding, Arithmetic), swapping the 'active' class between the
 * clicked tab/panel and deactivating the rest.
 */
function initTabs() {
    const tabs = document.querySelectorAll('.tab-nav .tab');
    const panels = document.querySelectorAll('.tab-panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetId = tab.dataset.tab;

            // Deactivate all tabs and panels
            tabs.forEach(t => {
                t.classList.remove('active');
                t.setAttribute('aria-selected', 'false');
            });
            panels.forEach(p => p.classList.remove('active'));

            // Activate clicked tab and panel
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
            document.getElementById(`panel-${targetId}`).classList.add('active');
        });
    });
}

// ==================== Converter Section ====================

/**
 * Wire up the Converter tab's input field and button: clicking
 * "Convert" or pressing Enter both trigger runConverter().
 */
function initConverter() {
    const input = document.getElementById('converter-input');
    const btn = document.getElementById('convert-btn');
    const output = document.getElementById('converter-output');

    btn.addEventListener('click', () => runConverter(input, output));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runConverter(input, output);
    });
}

/**
 * Read the decimal-input field, convert it via decimalToIEEE754(),
 * and render the result (or an error message on invalid input).
 *
 * @param {HTMLInputElement} input - The decimal-value input field
 * @param {HTMLElement} output - Container to render results/errors into
 */
function runConverter(input, output) {
    const value = input.value.trim();
    if (!value) {
        showError(output, 'Please enter a decimal number.');
        return;
    }

    try {
        const result = decimalToIEEE754(value);
        renderConverterOutput(output, result, value);
    } catch (err) {
        showError(output, `Conversion error: ${err.message}`);
    }
}

/**
 * Render the converter output with bit visualizer and detail cards.
 */
function renderConverterOutput(container, result, inputValue) {
    const { sign, exponentBits, mantissaBits, hex, formattedBinary, isSpecial, specialType,
        biasedExponent, unbiasedExponent, isDenormalized, decimalValue, binaryRepresentation } = result;

    // Build sign bit cells
    const signCells = `<div class="bit-cell sign">${sign}</div>`;

    // Build exponent bit cells
    const expCells = exponentBits.split('').map(b =>
        `<div class="bit-cell exponent">${b}</div>`
    ).join('');

    // Build mantissa bit cells
    const mantCells = mantissaBits.split('').map(b =>
        `<div class="bit-cell mantissa">${b}</div>`
    ).join('');

    // Special badge
    let specialBadgeHTML = '';
    if (isSpecial) {
        const badgeClass = (specialType === 'NaN' || specialType === 'Quiet NaN' || specialType === 'Signaling NaN') ? 'warn' : 'info';
        specialBadgeHTML = `
            <div class="special-badge ${badgeClass}">
                ⚠ Special Value: ${specialType}
            </div>`;
    } else if (isDenormalized) {
        specialBadgeHTML = `
            <div class="special-badge info">
                ℹ Denormalized Number
            </div>`;
    }

    // Decimal value display
    const decDisplay = isNaN(decimalValue) ? 'NaN'
        : !isFinite(decimalValue) ? (decimalValue > 0 ? '+Infinity' : '-Infinity')
            : Object.is(decimalValue, -0) ? '-0'
                : decimalValue.toString();

    container.innerHTML = `
        ${specialBadgeHTML}

        <div class="bit-visualizer">
            <div class="bit-visualizer-title">32-Bit Binary Representation</div>
            <div class="bits-container">
                <div class="bit-group">
                    <span class="bit-group-label sign-label">Sign</span>
                    <div class="bit-cells">${signCells}</div>
                </div>
                <div class="bit-group">
                    <span class="bit-group-label exponent-label">Exponent</span>
                    <div class="bit-cells">${expCells}</div>
                </div>
                <div class="bit-group">
                    <span class="bit-group-label mantissa-label">Mantissa</span>
                    <div class="bit-cells">${mantCells}</div>
                </div>
            </div>
        </div>

        <div class="result-grid">
            <div class="result-item full-width">
                <div class="result-label">Formatted Binary</div>
                <div class="result-value binary-full">${formattedBinary}</div>
            </div>
            <div class="result-item">
                <div class="result-label">Hexadecimal</div>
                <div class="result-value hex">0x${hex}</div>
            </div>
            <div class="result-item">
                <div class="result-label">Decimal Value</div>
                <div class="result-value ${isSpecial ? 'special' : ''}">${decDisplay}</div>
                <div class="result-subtext">Input: ${escapeHtml(inputValue)}</div>
            </div>
            <div class="result-item">
                <div class="result-label">Sign</div>
                <div class="result-value">${sign} <span style="color:var(--text-muted)">(${sign === 0 ? 'positive' : 'negative'})</span></div>
            </div>
            <div class="result-item">
                <div class="result-label">Exponent</div>
                <div class="result-value">${biasedExponent}</div>
                <div class="result-subtext">Biased (${biasedExponent}) = Unbiased (${unbiasedExponent}) + Bias (127)</div>
            </div>
            <div class="result-item">
                <div class="result-label">Mantissa (Significand)</div>
                <div class="result-value" style="font-size:0.82rem">${mantissaBits}</div>
                <div class="result-subtext">${isDenormalized ? '0.' : '1.'}${mantissaBits}</div>
            </div>
            ${binaryRepresentation ? `
            <div class="result-item">
                <div class="result-label">Binary of |value|</div>
                <div class="result-value" style="font-size:0.82rem">${binaryRepresentation.length > 40 ? binaryRepresentation.substring(0, 40) + '…' : binaryRepresentation}</div>
            </div>` : ''}
        </div>

        <button class="export-btn" onclick="exportConverterResult()">
            <svg class="export-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export as Text
        </button>
    `;

    container.classList.remove('hidden');

    // Store result for export
    container._lastResult = { ...result, inputValue };
}

// ==================== Rounding Section ====================

/**
 * Wire up the Rounding tab: toggling between decimal/binary mode
 * (which also swaps the input placeholder), and running the
 * comparison via the button or Enter key.
 */
function initRounding() {
    const modeToggles = document.querySelectorAll('.mode-toggle');
    const toggleGroup = document.querySelector('.mode-toggle-group');
    const input = document.getElementById('rounding-input');
    const precision = document.getElementById('rounding-precision');
    const btn = document.getElementById('round-btn');
    const output = document.getElementById('rounding-output');

    let currentMode = 'decimal';

    modeToggles.forEach(toggle => {
        toggle.addEventListener('click', () => {
            currentMode = toggle.dataset.mode;
            modeToggles.forEach(t => t.classList.remove('active'));
            toggle.classList.add('active');

            if (currentMode === 'binary') {
                toggleGroup.classList.add('binary');
                input.placeholder = 'e.g. 1.10011001';
            } else {
                toggleGroup.classList.remove('binary');
                input.placeholder = 'e.g. 3.14159';
            }
        });
    });

    btn.addEventListener('click', () => runRounding(input, precision, output, () => currentMode));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runRounding(input, precision, output, () => currentMode);
    });
}

/**
 * Read the rounding-input value and precision, validate them, then
 * run all four IEEE 754 rounding methods via roundAllMethods() and
 * render the comparison (or an error message on invalid input).
 *
 * @param {HTMLInputElement} input - The value-to-round input field
 * @param {HTMLInputElement} precisionInput - The precision (digits/bits) field
 * @param {HTMLElement} output - Container to render results/errors into
 * @param {() => 'decimal'|'binary'} getMode - Returns the currently selected input mode
 */
function runRounding(input, precisionInput, output, getMode) {
    let value = input.value.trim();
    const precision = parseInt(precisionInput.value, 10);
    const mode = getMode();

    if (!value) {
        showError(output, 'Please enter a number to round.');
        return;
    }
    if (isNaN(precision) || precision < 1) {
        showError(output, 'Precision must be at least 1.');
        return;
    }

    // Determine if negative and strip sign for rounding
    let isNegative = false;
    if (value.startsWith('-')) {
        isNegative = true;
        value = value.substring(1);
    }

    try {
        const results = roundAllMethods(value, precision, isNegative, mode);
        renderRoundingOutput(output, results, value, isNegative, mode, precision);
    } catch (err) {
        showError(output, `Rounding error: ${err.message}`);
    }
}

/**
 * Render the side-by-side comparison table of all four rounding
 * methods (truncate, ceiling, floor, nearest-even) for a given value.
 *
 * @param {HTMLElement} container - Container to render into
 * @param {Object} results - Output of roundAllMethods(), keyed by method name
 * @param {string} originalValue - The unsigned original value string
 * @param {boolean} isNegative - Whether the original input was negative
 * @param {'decimal'|'binary'} mode - Which input mode was used
 * @param {number} precision - Digits/bits of precision requested
 */
function renderRoundingOutput(container, results, originalValue, isNegative, mode, precision) {
    const sign = isNegative ? '-' : '';
    const methods = ['truncate', 'ceiling', 'floor', 'nearestEven'];

    const rows = methods.map(method => {
        const r = results[method];
        const changedClass = r.changed ? 'yes' : 'no';
        const changedText = r.changed ? 'Changed' : 'Unchanged';

        return `
            <tr>
                <td><span class="rounding-method-name">${r.methodName}</span></td>
                <td class="rounding-value" style="font-family:var(--font-mono)">${sign}${r.original}</td>
                <td class="rounding-value" style="font-family:var(--font-mono);font-weight:600">${sign}${r.rounded}</td>
                <td>
                    <span class="rounding-changed ${changedClass}"></span>
                    <span style="font-size:0.78rem;color:var(--text-muted);margin-left:4px">${changedText}</span>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="rounding-table-wrapper">
            <table class="rounding-table">
                <thead>
                    <tr>
                        <th>Method</th>
                        <th>Original</th>
                        <th>Rounded (${precision} ${mode === 'binary' ? 'bits' : 'digits'})</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows}
                </tbody>
            </table>
        </div>

        <button class="export-btn" onclick="exportRoundingResult()">
            <svg class="export-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export as Text
        </button>
    `;

    container.classList.remove('hidden');

    // Store for export
    container._lastResult = { results, originalValue: (isNegative ? '-' : '') + originalValue, mode, precision };
}

// ==================== Arithmetic Section ====================

/**
 * Wire up the Arithmetic tab: toggling between Addition/Multiplication
 * and running the calculation via the Calculate button.
 */
function initArithmetic() {
    const opBtns = document.querySelectorAll('.op-btn');
    const calculateBtn = document.getElementById('calculate-btn');
    const output = document.getElementById('arithmetic-output');

    let currentOp = 'add';

    opBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            currentOp = btn.dataset.op;
            opBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    calculateBtn.addEventListener('click', () => runArithmetic(output, () => currentOp));
}

/**
 * Read both operands (and their decimal/hex types), the selected
 * rounding method, and the operation type, then dispatch to
 * addIEEE754() or multiplyIEEE754() and render the step-by-step result.
 *
 * @param {HTMLElement} output - Container to render results/errors into
 * @param {() => 'add'|'multiply'} getOp - Returns the currently selected operation
 */
function runArithmetic(output, getOp) {
    const op1Str = document.getElementById('arith-op1').value.trim();
    const op2Str = document.getElementById('arith-op2').value.trim();
    const op1Type = document.getElementById('arith-op1-type').value;
    const op2Type = document.getElementById('arith-op2-type').value;
    const roundingMethod = document.getElementById('arith-rounding').value;
    const operation = getOp();

    if (!op1Str || !op2Str) {
        showError(output, 'Please enter both operands.');
        return;
    }

    try {
        let result;
        if (operation === 'add') {
            result = addIEEE754(op1Str, op2Str, op1Type, op2Type, roundingMethod);
        } else {
            result = multiplyIEEE754(op1Str, op2Str, op1Type, op2Type, roundingMethod);
        }
        renderArithmeticOutput(output, result, operation, op1Str, op2Str);
    } catch (err) {
        showError(output, `Arithmetic error: ${err.message}`);
    }
}

/**
 * Render the full arithmetic result: an expandable accordion of
 * calculation steps (parsing, alignment, GRS rounding, normalization,
 * etc.) followed by the final binary/hex/decimal result.
 *
 * @param {HTMLElement} container - Container to render into
 * @param {{steps: Object[], result: Object}} resultData - Output of addIEEE754()/multiplyIEEE754()
 * @param {'add'|'multiply'} operation - Which operation was performed
 * @param {string} op1Str - Raw operand 1 input string (for display)
 * @param {string} op2Str - Raw operand 2 input string (for display)
 */
function renderArithmeticOutput(container, { steps, result }, operation, op1Str, op2Str) {
    const opSymbol = operation === 'add' ? '+' : '×';

    // Build step cards
    const stepCards = steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        return `
            <div class="step-card ${isLast ? 'open' : ''}" data-step="${i}">
                <div class="step-header" onclick="this.parentElement.classList.toggle('open')">
                    <span class="step-number">${i + 1}</span>
                    <span class="step-title">${step.title}</span>
                    <svg class="step-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M6 9l6 6 6-6"/>
                    </svg>
                </div>
                <div class="step-body">
                    <div class="step-content">
                        <p>${step.content}</p>
                        ${step.details ? `<pre class="step-details">${escapeHtml(step.details)}</pre>` : ''}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Build final result display
    const decDisplay = isNaN(result.decimalValue) ? 'NaN'
        : !isFinite(result.decimalValue) ? (result.decimalValue > 0 ? '+Infinity' : '-Infinity')
            : Object.is(result.decimalValue, -0) ? '-0'
                : result.decimalValue.toString();

    // Special badge
    let specialBadgeHTML = '';
    if (result.isSpecial && result.specialType) {
        const badgeClass = result.specialType === 'NaN' ? 'warn' : 'info';
        specialBadgeHTML = `
            <div class="special-badge ${badgeClass}" style="margin-bottom:16px">
                ⚠ Special Result: ${result.specialType}
            </div>`;
    }

    container.innerHTML = `
        <div style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:16px;font-weight:500">
            ${escapeHtml(op1Str)} ${opSymbol} ${escapeHtml(op2Str)}
        </div>

        <div class="steps-container">
            ${stepCards}
        </div>

        ${specialBadgeHTML}

        <div class="final-result-card">
            <div class="final-result-title">Final Result</div>
            <div class="result-grid">
                <div class="result-item full-width" style="background:transparent;border:none;padding:0;box-shadow:none">
                    <div class="result-label">Binary</div>
                    <div class="result-value binary-full">${result.formattedBinary}</div>
                </div>
                <div class="result-item" style="background:transparent;border:none;padding:8px 0;box-shadow:none">
                    <div class="result-label">Hexadecimal</div>
                    <div class="result-value hex">0x${result.hex}</div>
                </div>
                <div class="result-item" style="background:transparent;border:none;padding:8px 0;box-shadow:none">
                    <div class="result-label">Decimal</div>
                    <div class="result-value ${result.isSpecial ? 'special' : ''}">${decDisplay}</div>
                </div>
            </div>
        </div>

        <button class="export-btn" onclick="exportArithmeticResult()">
            <svg class="export-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export as Text
        </button>
    `;

    container.classList.remove('hidden');

    // Store for export
    container._lastResult = { steps, result, operation, op1Str, op2Str };
}

// ==================== Export Functions ====================

/**
 * Export functions are attached to window so they can be called from onclick attributes.
 */
/**
 * Build a plain-text summary of the last Converter result (pulled from
 * container._lastResult, set in renderConverterOutput()) and download it.
 */
window.exportConverterResult = function () {
    const container = document.getElementById('converter-output');
    const data = container._lastResult;
    if (!data) return;

    const text = [
        '=== IEEE 754 Single-Precision Conversion ===',
        `Input: ${data.inputValue}`,
        `Binary: ${data.formattedBinary}`,
        `Hex: 0x${data.hex}`,
        `Sign: ${data.sign} (${data.sign === 0 ? 'positive' : 'negative'})`,
        `Exponent: ${data.biasedExponent} (unbiased: ${data.unbiasedExponent})`,
        `Mantissa: ${data.mantissaBits}`,
        `Decimal Value: ${data.decimalValue}`,
        data.isSpecial ? `Special: ${data.specialType}` : '',
        data.isDenormalized ? 'Type: Denormalized' : ''
    ].filter(Boolean).join('\n');

    downloadText(text, 'ieee754_conversion.txt');
};

/**
 * Build a plain-text summary of the last Rounding comparison (pulled
 * from container._lastResult, set in renderRoundingOutput()) and download it.
 */
window.exportRoundingResult = function () {
    const container = document.getElementById('rounding-output');
    const data = container._lastResult;
    if (!data) return;

    const methods = ['truncate', 'ceiling', 'floor', 'nearestEven'];
    const rows = methods.map(m => {
        const r = data.results[m];
        return `${r.methodName}: ${r.rounded} (${r.changed ? 'changed' : 'unchanged'})`;
    });

    const text = [
        '=== IEEE 754 Rounding Methods ===',
        `Original: ${data.originalValue}`,
        `Precision: ${data.precision} ${data.mode === 'binary' ? 'bits' : 'digits'}`,
        '',
        ...rows
    ].join('\n');

    downloadText(text, 'ieee754_rounding.txt');
};

/**
 * Build a plain-text summary of the last Arithmetic result — including
 * every calculation step — (pulled from container._lastResult, set in
 * renderArithmeticOutput()) and download it.
 */
window.exportArithmeticResult = function () {
    const container = document.getElementById('arithmetic-output');
    const data = container._lastResult;
    if (!data) return;

    const opSymbol = data.operation === 'add' ? '+' : '×';
    const stepTexts = data.steps.map((s, i) =>
        `Step ${i + 1}: ${s.title}\n${s.content}${s.details ? '\n' + s.details : ''}`
    );

    const decDisplay = isNaN(data.result.decimalValue) ? 'NaN'
        : !isFinite(data.result.decimalValue) ? (data.result.decimalValue > 0 ? '+∞' : '-∞')
            : data.result.decimalValue.toString();

    const text = [
        `=== IEEE 754 ${data.operation === 'add' ? 'Addition' : 'Multiplication'} ===`,
        `${data.op1Str} ${opSymbol} ${data.op2Str}`,
        '',
        ...stepTexts,
        '',
        '=== Final Result ===',
        `Binary: ${data.result.formattedBinary}`,
        `Hex: 0x${data.result.hex}`,
        `Decimal: ${decDisplay}`
    ].join('\n');

    downloadText(text, `ieee754_${data.operation}.txt`);
};

// ==================== Utility Functions ====================

/**
 * Display an error message in the output container.
 */
function showError(container, message) {
    container.innerHTML = `
        <div class="error-card">
            <svg class="error-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="15" y1="9" x2="9" y2="15"/>
                <line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
            <span>${escapeHtml(message)}</span>
        </div>
    `;
    container.classList.remove('hidden');
}

/**
 * Escape HTML special characters to prevent XSS.
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Trigger a text file download in the browser.
 */
function downloadText(content, filename) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}