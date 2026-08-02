/**
 * IEEE 754 Rounding Methods Module
 * 
 * Implements the four IEEE 754 rounding modes:
 *   1. Truncation (toward zero)
 *   2. Ceiling / Round-Up (toward +∞)
 *   3. Floor / Round-Down (toward −∞)
 *   4. Round to Nearest, Ties to Even (banker's rounding)
 * 
 * Supports both decimal and binary inputs, as well as
 * Guard-Round-Sticky (GRS) bit rounding for arithmetic operations.
 * 
 * @module rounding
 */

/**
 * Human-readable names for each rounding method.
 * @constant {Object.<string, string>}
 */
const METHOD_NAMES = {
    truncate: 'Truncation (toward zero)',
    ceiling: 'Round Up (toward +∞)',
    floor: 'Round Down (toward −∞)',
    nearestEven: 'Round to Nearest (Ties to Even)'
};

/**
 * Round a value (decimal or binary string) to a target precision
 * using the specified IEEE 754 rounding method.
 * 
 * @param {string} valueStr - The number to round (e.g., "3.14159" or "1.10011001")
 * @param {number} targetPrecision - Digits/bits to keep after the decimal/binary point
 * @param {string} method - One of: 'truncate', 'ceiling', 'floor', 'nearestEven'
 * @param {boolean} isNegative - Whether the number is negative
 * @param {string} inputMode - 'decimal' or 'binary'
 * @returns {Object} Rounding result
 */
export function roundValue(valueStr, targetPrecision, method, isNegative, inputMode) {
    if (inputMode === 'binary') {
        return roundBinaryValue(valueStr, targetPrecision, method, isNegative);
    }
    return roundDecimalValue(valueStr, targetPrecision, method, isNegative);
}

/**
 * Apply all four rounding methods and return comparison results.
 * 
 * @param {string} valueStr - The number to round
 * @param {number} targetPrecision - Digits/bits to keep after the point
 * @param {boolean} isNegative - Whether the number is negative
 * @param {string} inputMode - 'decimal' or 'binary'
 * @returns {Object} Results for all four methods
 */
export function roundAllMethods(valueStr, targetPrecision, isNegative, inputMode) {
    return {
        truncate: roundValue(valueStr, targetPrecision, 'truncate', isNegative, inputMode),
        ceiling: roundValue(valueStr, targetPrecision, 'ceiling', isNegative, inputMode),
        floor: roundValue(valueStr, targetPrecision, 'floor', isNegative, inputMode),
        nearestEven: roundValue(valueStr, targetPrecision, 'nearestEven', isNegative, inputMode)
    };
}

/**
 * Round mantissa using Guard, Round, and Sticky bits.
 * Used by arithmetic operations after mantissa operations.
 * 
 * GRS Decision Table:
 *   G=0, R=x, S=x → truncate (exact or < half)
 *   G=1, R=0, S=0 → tie (exactly half) → round to even
 *   G=1, R=0, S=1 → round up (> half)
 *   G=1, R=1, S=x → round up (> half)
 * 
 * @param {string} mantissaBits - Mantissa bits string
 * @param {number} guardBit - Guard bit (0 or 1)
 * @param {number} roundBit - Round bit (0 or 1)
 * @param {number} stickyBit - Sticky bit (0 or 1)
 * @param {boolean} isNegative - Whether the number is negative
 * @param {string} method - Rounding method
 * @returns {Object} Rounded mantissa and whether rounding occurred
 */
export function roundWithGRS(mantissaBits, guardBit, roundBit, stickyBit, isNegative, method) {
    const anyGRS = guardBit || roundBit || stickyBit;

    let shouldRoundUp = false;

    switch (method) {
        case 'truncate':
            // Never round up — always toward zero
            shouldRoundUp = false;
            break;

        case 'ceiling':
            // Round toward +∞
            // If positive and any GRS bit set → round up (increase magnitude)
            // If negative → truncate (toward +∞ means toward zero for negatives)
            shouldRoundUp = !isNegative && anyGRS;
            break;

        case 'floor':
            // Round toward −∞
            // If negative and any GRS bit set → round up in magnitude (more negative)
            // If positive → truncate
            shouldRoundUp = isNegative && anyGRS;
            break;

        case 'nearestEven':
        default:
            // Round to nearest, ties to even
            if (guardBit === 0) {
                // < half → truncate
                shouldRoundUp = false;
            } else if (roundBit === 1 || stickyBit === 1) {
                // > half → round up
                shouldRoundUp = true;
            } else {
                // Exactly half (G=1, R=0, S=0) → round to even
                // Round up only if last mantissa bit is 1 (odd)
                const lastBit = mantissaBits[mantissaBits.length - 1];
                shouldRoundUp = lastBit === '1';
            }
            break;
    }

    if (!shouldRoundUp) {
        return { roundedMantissa: mantissaBits, roundedUp: false };
    }

    // Add 1 to the mantissa (binary increment with carry propagation)
    const rounded = binaryIncrement(mantissaBits);
    return { roundedMantissa: rounded, roundedUp: true };
}

// ==================== Internal: Binary Rounding ====================

/**
 * Round a binary string value at the specified bit precision.
 * 
 * @param {string} valueStr - Binary string (e.g., "1.10011001")
 * @param {number} targetPrecision - Number of fractional bits to keep
 * @param {string} method - Rounding method
 * @param {boolean} isNegative - Whether the original number is negative
 * @returns {Object} Rounding result
 */
function roundBinaryValue(valueStr, targetPrecision, method, isNegative) {
    const original = valueStr;
    const dotIndex = valueStr.indexOf('.');

    // No decimal point — nothing to round
    if (dotIndex === -1) {
        return {
            original,
            rounded: valueStr,
            method,
            methodName: METHOD_NAMES[method],
            changed: false
        };
    }

    const intPart = valueStr.substring(0, dotIndex);
    const fracPart = valueStr.substring(dotIndex + 1);

    // If the fractional part is already shorter or equal, no rounding needed
    if (fracPart.length <= targetPrecision) {
        return {
            original,
            rounded: valueStr,
            method,
            methodName: METHOD_NAMES[method],
            changed: false
        };
    }

    // Split into kept and removed parts
    const keptFrac = fracPart.substring(0, targetPrecision);
    const removedFrac = fracPart.substring(targetPrecision);

    // Check if any removed bits are 1
    const hasRemovedBits = removedFrac.includes('1');

    // Determine if the removed portion is exactly half
    const isExactlyHalf = removedFrac[0] === '1' && !removedFrac.substring(1).includes('1');
    const isMoreThanHalf = removedFrac[0] === '1' && removedFrac.substring(1).includes('1');

    let shouldRoundUp = false;

    switch (method) {
        case 'truncate':
            shouldRoundUp = false;
            break;

        case 'ceiling':
            // Toward +∞: positive rounds up, negative truncates
            shouldRoundUp = !isNegative && hasRemovedBits;
            break;

        case 'floor':
            // Toward −∞: negative rounds up in magnitude, positive truncates
            shouldRoundUp = isNegative && hasRemovedBits;
            break;

        case 'nearestEven':
        default:
            if (isMoreThanHalf) {
                shouldRoundUp = true;
            } else if (isExactlyHalf) {
                // Ties to even: round up only if last kept bit is 1 (odd)
                const lastKeptBit = targetPrecision > 0 ? keptFrac[targetPrecision - 1] : intPart[intPart.length - 1];
                shouldRoundUp = lastKeptBit === '1';
            }
            // else: less than half → truncate
            break;
    }

    let rounded;
    if (shouldRoundUp) {
        // Reconstruct the kept portion as a binary string, then increment
        const fullKept = intPart + keptFrac;
        const incremented = binaryIncrement(fullKept);
        // Split back into integer and fractional parts
        if (targetPrecision > 0) {
            const newIntPart = incremented.substring(0, incremented.length - targetPrecision);
            const newFracPart = incremented.substring(incremented.length - targetPrecision);
            rounded = `${newIntPart}.${newFracPart}`;
        } else {
            rounded = incremented;
        }
    } else {
        if (targetPrecision > 0) {
            rounded = `${intPart}.${keptFrac}`;
        } else {
            rounded = intPart;
        }
    }

    return {
        original,
        rounded,
        method,
        methodName: METHOD_NAMES[method],
        changed: rounded !== (targetPrecision > 0 ? `${intPart}.${keptFrac}` : intPart)
    };
}

// ==================== Internal: Decimal Rounding ====================

/**
 * Round a decimal string value at the specified digit precision.
 * 
 * @param {string} valueStr - Decimal string (e.g., "3.14159")
 * @param {number} targetPrecision - Number of decimal digits to keep
 * @param {string} method - Rounding method
 * @param {boolean} isNegative - Whether the original number is negative
 * @returns {Object} Rounding result
 */
function roundDecimalValue(valueStr, targetPrecision, method, isNegative) {
    const original = valueStr;
    const dotIndex = valueStr.indexOf('.');

    // No decimal point — nothing to round
    if (dotIndex === -1) {
        return {
            original,
            rounded: valueStr,
            method,
            methodName: METHOD_NAMES[method],
            changed: false
        };
    }

    const intPart = valueStr.substring(0, dotIndex);
    const fracPart = valueStr.substring(dotIndex + 1);

    // If fractional part is shorter or equal, no rounding needed
    if (fracPart.length <= targetPrecision) {
        return {
            original,
            rounded: valueStr,
            method,
            methodName: METHOD_NAMES[method],
            changed: false
        };
    }

    const keptFrac = fracPart.substring(0, targetPrecision);
    const removedFrac = fracPart.substring(targetPrecision);

    // Check if any removed digits are non-zero
    const hasRemovedDigits = removedFrac.split('').some(d => d !== '0');

    // Determine the removed value relative to half
    const firstRemovedDigit = parseInt(removedFrac[0], 10);
    const restOfRemoved = removedFrac.substring(1);
    const isExactlyHalf = firstRemovedDigit === 5 && !restOfRemoved.split('').some(d => d !== '0');
    const isMoreThanHalf = firstRemovedDigit > 5 || (firstRemovedDigit === 5 && restOfRemoved.split('').some(d => d !== '0'));

    let shouldRoundUp = false;

    switch (method) {
        case 'truncate':
            shouldRoundUp = false;
            break;

        case 'ceiling':
            shouldRoundUp = !isNegative && hasRemovedDigits;
            break;

        case 'floor':
            shouldRoundUp = isNegative && hasRemovedDigits;
            break;

        case 'nearestEven':
        default:
            if (isMoreThanHalf) {
                shouldRoundUp = true;
            } else if (isExactlyHalf) {
                // Ties to even
                const lastKeptDigit = targetPrecision > 0
                    ? parseInt(keptFrac[targetPrecision - 1], 10)
                    : parseInt(intPart[intPart.length - 1], 10);
                shouldRoundUp = lastKeptDigit % 2 !== 0;
            }
            break;
    }

    let rounded;
    if (shouldRoundUp) {
        rounded = decimalIncrement(intPart, keptFrac, targetPrecision);
    } else {
        if (targetPrecision > 0) {
            rounded = `${intPart}.${keptFrac}`;
        } else {
            rounded = intPart;
        }
    }

    const truncated = targetPrecision > 0 ? `${intPart}.${keptFrac}` : intPart;

    return {
        original,
        rounded,
        method,
        methodName: METHOD_NAMES[method],
        changed: rounded !== truncated
    };
}

// ==================== Utility Functions ====================

/**
 * Increment a binary string by 1 with carry propagation.
 * 
 * @param {string} binaryStr - Binary digits string
 * @returns {string} Incremented binary string
 */
function binaryIncrement(binaryStr) {
    const bits = binaryStr.split('');
    let carry = 1;

    for (let i = bits.length - 1; i >= 0 && carry; i--) {
        const sum = parseInt(bits[i], 10) + carry;
        bits[i] = (sum % 2).toString();
        carry = Math.floor(sum / 2);
    }

    // If there's still a carry, prepend a '1'
    if (carry) {
        bits.unshift('1');
    }

    return bits.join('');
}

/**
 * Increment a decimal number represented by integer and fractional strings.
 * 
 * @param {string} intPart - Integer part string
 * @param {string} fracPart - Fractional part string (kept digits)
 * @param {number} precision - Number of fractional digits
 * @returns {string} The incremented decimal string
 */
function decimalIncrement(intPart, fracPart, precision) {
    if (precision === 0) {
        // Increment the integer part
        const incremented = (BigInt(intPart) + 1n).toString();
        return incremented;
    }

    // Increment the last fractional digit and propagate carry
    const digits = fracPart.split('').map(Number);
    let carry = 1;

    for (let i = digits.length - 1; i >= 0 && carry; i--) {
        const sum = digits[i] + carry;
        digits[i] = sum % 10;
        carry = Math.floor(sum / 10);
    }

    const newFrac = digits.join('');

    if (carry) {
        // Carry propagates into integer part
        const newInt = (BigInt(intPart) + 1n).toString();
        return `${newInt}.${newFrac}`;
    }

    return `${intPart}.${newFrac}`;
}
