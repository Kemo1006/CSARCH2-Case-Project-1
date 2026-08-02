/**
 * IEEE 754 Single-Precision (Binary32) Conversion Module
 * 
 * Handles conversion between decimal numbers and their IEEE 754
 * single-precision floating-point representation.
 * 
 * Format: 1 sign bit | 8 exponent bits (bias 127) | 23 mantissa bits
 * 
 * @module ieee754
 */

/** @constant {number} Exponent bias for single-precision */
const BIAS = 127;
/** @constant {number} Number of exponent bits */
const EXPONENT_BITS = 8;
/** @constant {number} Number of mantissa (significand) bits */
const MANTISSA_BITS = 23;
/** @constant {number} Maximum biased exponent for normal numbers */
const MAX_EXPONENT = 254;
/** @constant {number} Special exponent value (all 1s) for Inf/NaN */
const SPECIAL_EXPONENT = 255;

/**
 * Convert a decimal number string to its IEEE 754 single-precision representation.
 * 
 * @param {string} inputStr - Decimal number string (e.g., "-12.75", "NaN", "Infinity")
 * @returns {Object} IEEE 754 components
 */
export function decimalToIEEE754(inputStr) {
    const trimmed = inputStr.trim();

    // --- Handle special string inputs ---
    const lower = trimmed.toLowerCase();

    if (lower === 'nan') {
        return buildSpecial(0, SPECIAL_EXPONENT, '10000000000000000000000', 'Quiet NaN');
    }
    if (lower === 'snan' || lower === 'signaling nan') {
        return buildSpecial(0, SPECIAL_EXPONENT, '00000000000000000000001', 'Signaling NaN');
    }
    if (lower === 'qnan' || lower === 'quiet nan') {
        return buildSpecial(0, SPECIAL_EXPONENT, '10000000000000000000000', 'Quiet NaN');
    }
    if (lower === 'infinity' || lower === '+infinity' || lower === '+inf' || lower === 'inf') {
        return buildSpecial(0, SPECIAL_EXPONENT, '00000000000000000000000', '+Infinity');
    }
    if (lower === '-infinity' || lower === '-inf') {
        return buildSpecial(1, SPECIAL_EXPONENT, '00000000000000000000000', '-Infinity');
    }

    // Parse as a number
    let value = parseFloat(trimmed);

    // Check for invalid input
    if (isNaN(value) && lower !== 'nan') {
        // Check if it might be a hex input without 0x prefix
        if (/^[0-9a-fA-F]{8}$/.test(trimmed)) {
            return hexToIEEE754(trimmed);
        }
        return buildSpecial(0, SPECIAL_EXPONENT, '10000000000000000000000', 'Quiet NaN');
    }

    // Use JavaScript's native Float32 conversion for exact bit-level accuracy.
    // This handles all edge cases: denormalized numbers, max/min values, overflow to infinity, etc.
    const float32 = new Float32Array(1);
    float32[0] = value;
    const view = new DataView(float32.buffer);
    const rawBits = view.getUint32(0, true); // true = read as little-endian, matching Float32Array's platform-native byte order

    const sign = (rawBits >>> 31) & 1;
    const biasedExponent = (rawBits >>> 23) & 0xFF;
    const mantissaInt = rawBits & 0x7FFFFF;
    const mantissaBits = mantissaInt.toString(2).padStart(MANTISSA_BITS, '0');

    // Determine special type
    if (biasedExponent === SPECIAL_EXPONENT) {
        if (mantissaInt === 0) {
            const specialType = sign === 1 ? '-Infinity' : '+Infinity';
            return buildSpecial(sign, SPECIAL_EXPONENT, mantissaBits, specialType);
        }
        return buildSpecial(sign, SPECIAL_EXPONENT, mantissaBits, 'Quiet NaN');
    }

    if (biasedExponent === 0 && mantissaInt === 0) {
        const specialType = sign === 1 ? '-Zero' : '+Zero';
        return buildResult(sign, 0, mantissaBits, specialType, true, true, '0.0');
    }

    // Denormalized number
    if (biasedExponent === 0) {
        const absValue = Math.abs(value);
        const binaryRep = decimalToBinaryString(absValue);
        return buildResult(sign, 0, mantissaBits, null, true, false, binaryRep);
    }

    // Normal number
    const absValue = Math.abs(value);
    const binaryRep = decimalToBinaryString(absValue);
    return buildResult(sign, biasedExponent, mantissaBits, null, false, false, binaryRep);
}

/**
 * Parse an IEEE 754 hex string into its components.
 * 
 * @param {string} hexStr - Hex string (e.g., "C14CCCCD" or "0xC14CCCCD")
 * @returns {Object} IEEE 754 components
 */
export function hexToIEEE754(hexStr) {
    let hex = hexStr.trim().toUpperCase();
    if (hex.startsWith('0X')) hex = hex.substring(2);

    // Validate hex string
    if (!/^[0-9A-F]{1,8}$/.test(hex)) {
        return buildSpecial(0, SPECIAL_EXPONENT, '10000000000000000000000', 'NaN');
    }

    // Pad to 8 hex chars
    hex = hex.padStart(8, '0');

    // Convert hex to 32-bit binary
    const fullBinary = parseInt(hex, 16).toString(2).padStart(32, '0');

    // Extract fields
    const sign = parseInt(fullBinary[0], 2);
    const exponentBits = fullBinary.substring(1, 9);
    const mantissaBits = fullBinary.substring(9, 32);
    const biasedExponent = parseInt(exponentBits, 2);

    // Determine special types
    let specialType = null;
    let isSpecial = false;
    let isDenormalized = false;

    if (biasedExponent === SPECIAL_EXPONENT) {
        isSpecial = true;
        if (mantissaBits === '00000000000000000000000') {
            specialType = sign === 1 ? '-Infinity' : '+Infinity';
        } else {
            // Check MSB of mantissa to distinguish QNaN from SNaN
            specialType = mantissaBits[0] === '1' ? 'Quiet NaN' : 'Signaling NaN';
        }
    } else if (biasedExponent === 0 && mantissaBits === '00000000000000000000000') {
        isSpecial = true;
        specialType = sign === 1 ? '-Zero' : '+Zero';
    } else if (biasedExponent === 0) {
        isDenormalized = true;
    }

    const decimalValue = ieee754ToDecimal(sign, biasedExponent, mantissaBits);
    const unbiasedExponent = biasedExponent === 0
        ? (isDenormalized ? -126 : 0)
        : biasedExponent - BIAS;

    // Build binary representation of the value
    let binaryRep = '';
    if (!isSpecial) {
        binaryRep = decimalToBinaryString(Math.abs(decimalValue));
    }

    return {
        sign,
        exponentBits,
        mantissaBits,
        hex: hex,
        fullBinary,
        formattedBinary: formatBinary(fullBinary),
        isSpecial,
        specialType,
        biasedExponent,
        unbiasedExponent,
        isDenormalized,
        decimalValue,
        binaryRepresentation: binaryRep
    };
}

/**
 * Convert IEEE 754 components back to a decimal number.
 * 
 * @param {number} sign - Sign bit (0 or 1)
 * @param {number} biasedExponent - Biased exponent (0-255)
 * @param {string} mantissaBits - 23-bit mantissa string
 * @returns {number} Decimal value
 */
export function ieee754ToDecimal(sign, biasedExponent, mantissaBits) {
    const signMultiplier = sign === 1 ? -1 : 1;

    if (biasedExponent === SPECIAL_EXPONENT) {
        if (mantissaBits === '00000000000000000000000') {
            return sign === 1 ? -Infinity : Infinity;
        }
        return NaN;
    }

    if (biasedExponent === 0) {
        if (mantissaBits === '00000000000000000000000') {
            return sign === 1 ? -0 : 0;
        }
        // Denormalized: (-1)^s × 2^(-126) × 0.mantissa
        let mantissaValue = 0;
        for (let i = 0; i < mantissaBits.length; i++) {
            if (mantissaBits[i] === '1') {
                mantissaValue += Math.pow(2, -(i + 1));
            }
        }
        return signMultiplier * Math.pow(2, -126) * mantissaValue;
    }

    // Normalized: (-1)^s × 2^(e-127) × 1.mantissa
    const unbiasedExponent = biasedExponent - BIAS;
    let mantissaValue = 1; // implicit leading 1
    for (let i = 0; i < mantissaBits.length; i++) {
        if (mantissaBits[i] === '1') {
            mantissaValue += Math.pow(2, -(i + 1));
        }
    }
    return signMultiplier * Math.pow(2, unbiasedExponent) * mantissaValue;
}

/**
 * Format a 32-bit binary string with spaces: "S EEEEEEEE MMMMMMMMMMMMMMMMMMMMMMM"
 * 
 * @param {string} bits - 32-character binary string
 * @returns {string} Formatted binary string
 */
export function formatBinary(bits) {
    if (bits.length !== 32) return bits;
    return `${bits[0]} ${bits.substring(1, 9)} ${bits.substring(9)}`;
}

/**
 * Convert a positive decimal number to its binary string representation.
 * 
 * @param {number} num - Positive number to convert
 * @returns {string} Binary representation (e.g., "1100.11")
 */
export function decimalToBinaryString(num) {
    if (num === 0) return '0.0';

    const intPart = Math.floor(num);
    let fracPart = num - intPart;

    // Integer part
    let intBinary = intPart === 0 ? '0' : '';
    let temp = intPart;
    while (temp > 0) {
        intBinary = (temp % 2) + intBinary;
        temp = Math.floor(temp / 2);
    }
    if (intBinary === '') intBinary = '0';

    // Fractional part — generate up to 150 bits for precision
    let fracBinary = '';
    const maxFracBits = 150;
    let iter = 0;
    while (fracPart > 0 && iter < maxFracBits) {
        fracPart *= 2;
        if (fracPart >= 1) {
            fracBinary += '1';
            fracPart -= 1;
        } else {
            fracBinary += '0';
        }
        iter++;
    }

    if (fracBinary === '') fracBinary = '0';

    return `${intBinary}.${fracBinary}`;
}

// ==================== Internal Helper Functions ====================

/**
 * Build a result object for special values (NaN, Infinity).
 *
 * @param {number} sign - Sign bit (0 or 1)
 * @param {number} biasedExponent - Biased exponent (always SPECIAL_EXPONENT/255 here)
 * @param {string} mantissaBits - 23-bit mantissa string
 * @param {string} specialType - Label for the special value, e.g. 'Quiet NaN',
 *   'Signaling NaN', '+Infinity', '-Infinity'
 * @returns {Object} IEEE 754 components, with isSpecial always true
 */
function buildSpecial(sign, biasedExponent, mantissaBits, specialType) {
    const exponentBits = biasedExponent.toString(2).padStart(EXPONENT_BITS, '0');
    const fullBinary = `${sign}${exponentBits}${mantissaBits}`;
    const hex = parseInt(fullBinary, 2).toString(16).toUpperCase().padStart(8, '0');

    let decimalValue;
    if (specialType === 'NaN' || specialType === 'Quiet NaN' || specialType === 'Signaling NaN') decimalValue = NaN;
    else if (specialType === '+Infinity') decimalValue = Infinity;
    else if (specialType === '-Infinity') decimalValue = -Infinity;
    else if (specialType === '+Zero') decimalValue = 0;
    else if (specialType === '-Zero') decimalValue = -0;
    else decimalValue = ieee754ToDecimal(sign, biasedExponent, mantissaBits);

    return {
        sign,
        exponentBits,
        mantissaBits,
        hex,
        fullBinary,
        formattedBinary: formatBinary(fullBinary),
        isSpecial: true,
        specialType,
        biasedExponent,
        unbiasedExponent: biasedExponent === 0 ? 0 : biasedExponent - BIAS,
        isDenormalized: false,
        decimalValue,
        binaryRepresentation: ''
    };
}

/**
 * Build a result object for normal and denormalized numbers.
 *
 * @param {number} sign - Sign bit (0 or 1)
 * @param {number} biasedExponent - Biased exponent (0 for denormalized/zero, 1-254 for normal)
 * @param {string} mantissaBits - 23-bit mantissa string
 * @param {?string} specialType - Special-value label if applicable, otherwise null
 *   (the actual '+Zero'/'-Zero' label is derived from `isZero`+`sign`, not passed in directly)
 * @param {boolean} isDenormalized - Whether this is a denormalized (subnormal) number
 * @param {boolean} isZero - Whether the value is exactly zero
 * @param {string} binaryRep - Binary string representation of |value| (e.g. "1100.11")
 * @returns {Object} IEEE 754 components
 */
function buildResult(sign, biasedExponent, mantissaBits, specialType, isDenormalized, isZero, binaryRep) {
    const exponentBits = biasedExponent.toString(2).padStart(EXPONENT_BITS, '0');
    const fullBinary = `${sign}${exponentBits}${mantissaBits}`;
    const hex = parseInt(fullBinary, 2).toString(16).toUpperCase().padStart(8, '0');
    const decimalValue = ieee754ToDecimal(sign, biasedExponent, mantissaBits);
    const unbiasedExponent = biasedExponent === 0 ? -126 : biasedExponent - BIAS;

    return {
        sign,
        exponentBits,
        mantissaBits,
        hex,
        fullBinary,
        formattedBinary: formatBinary(fullBinary),
        isSpecial: isZero || specialType !== null,
        specialType: isZero ? (sign === 1 ? '-Zero' : '+Zero') : specialType,
        biasedExponent,
        unbiasedExponent,
        isDenormalized,
        decimalValue,
        binaryRepresentation: binaryRep
    };
}