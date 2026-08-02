/**
 * IEEE 754 Arithmetic Operations Module
 * 
 * Implements single-precision floating-point addition and multiplication
 * with full step-by-step tracing, Guard-Round-Sticky (GRS) bit handling,
 * and configurable rounding modes.
 * 
 * @module arithmetic
 */

import { decimalToIEEE754, hexToIEEE754, ieee754ToDecimal, formatBinary } from './ieee754.js';
import { roundWithGRS } from './rounding.js';

/** @constant {number} Exponent bias for single-precision */
const BIAS = 127;
/** @constant {number} Number of mantissa bits */
const MANTISSA_BITS = 23;
/** @constant {number} Special exponent (all 1s) */
const SPECIAL_EXPONENT = 255;

/**
 * Add two IEEE 754 single-precision numbers.
 * 
 * @param {string} op1Str - First operand string
 * @param {string} op2Str - Second operand string
 * @param {string} op1Type - 'decimal' or 'hex'
 * @param {string} op2Type - 'decimal' or 'hex'
 * @param {string} roundingMethod - Rounding method to apply
 * @returns {Object} Step-by-step solution and final result
 */
export function addIEEE754(op1Str, op2Str, op1Type, op2Type, roundingMethod) {
    const steps = [];

    // Step 1: Parse operands
    const op1 = parseOperand(op1Str, op1Type);
    const op2 = parseOperand(op2Str, op2Type);

    steps.push({
        title: 'Parse Operands',
        content: 'Convert both operands to their IEEE 754 single-precision representations.',
        details:
            `Operand 1: ${op1Str} (${op1Type})\n` +
            `  Binary: ${op1.formattedBinary}\n` +
            `  Hex:    0x${op1.hex}\n` +
            `  Sign: ${op1.sign}, Exponent: ${op1.biasedExponent} (unbiased: ${op1.unbiasedExponent}), ` +
            `Denorm: ${op1.isDenormalized}\n\n` +
            `Operand 2: ${op2Str} (${op2Type})\n` +
            `  Binary: ${op2.formattedBinary}\n` +
            `  Hex:    0x${op2.hex}\n` +
            `  Sign: ${op2.sign}, Exponent: ${op2.biasedExponent} (unbiased: ${op2.unbiasedExponent}), ` +
            `Denorm: ${op2.isDenormalized}`
    });

    // Step 2: Handle special cases
    const specialResult = handleAdditionSpecialCases(op1, op2, steps);
    if (specialResult) return { steps, result: specialResult };

    // Step 3: Determine effective exponents and mantissas
    // Use the full mantissa with implicit bit: "1" + mantissaBits (or "0" for denorm)
    const getEffectiveExponent = (op) => op.isDenormalized ? -126 : op.biasedExponent - BIAS;
    const getImplicitBit = (op) => (op.biasedExponent === 0) ? '0' : '1';

    let exp1 = getEffectiveExponent(op1);
    let exp2 = getEffectiveExponent(op2);
    let mant1 = getImplicitBit(op1) + op1.mantissaBits; // 24 bits
    let mant2 = getImplicitBit(op2) + op2.mantissaBits; // 24 bits
    let sign1 = op1.sign;
    let sign2 = op2.sign;

    // Ensure op1 has the larger (or equal) exponent
    let swapped = false;
    if (exp2 > exp1 || (exp2 === exp1 && parseInt(mant2, 2) > parseInt(mant1, 2))) {
        [exp1, exp2] = [exp2, exp1];
        [mant1, mant2] = [mant2, mant1];
        [sign1, sign2] = [sign2, sign1];
        swapped = true;
    }

    const expDiff = exp1 - exp2;

    steps.push({
        title: 'Exponent Alignment',
        content: `Align exponents by shifting the smaller mantissa right by ${expDiff} position(s).` +
            (swapped ? ' (Operands were swapped so the larger exponent comes first.)' : ''),
        details:
            `Exponent 1 (larger): ${exp1} (biased: ${exp1 + BIAS})\n` +
            `Exponent 2 (smaller): ${exp2} (biased: ${exp2 + BIAS})\n` +
            `Difference: ${expDiff}\n\n` +
            `Mantissa 1 (with implicit bit): ${mant1}\n` +
            `Mantissa 2 (before shift):      ${mant2}`
    });

    // Step 4: Shift mant2 right by expDiff, collecting GRS bits
    let guardBit = 0, roundBit = 0, stickyBit = 0;

    // Extend mantissas for precision: work with 24-bit mantissas
    let shiftedMant2Bits = mant2.split('').map(Number);

    for (let i = 0; i < expDiff; i++) {
        // Bits shifted out become GRS
        const shiftedOut = shiftedMant2Bits.pop() || 0;

        // Sticky accumulates OR of all bits shifted past Round
        stickyBit = stickyBit | roundBit;
        roundBit = guardBit;
        guardBit = shiftedOut;

        // Prepend 0 at the front
        shiftedMant2Bits.unshift(0);
    }

    const shiftedMant2 = shiftedMant2Bits.map(String).join('');

    steps.push({
        title: 'Mantissa Shift & GRS Bits',
        content: `After shifting, extract Guard, Round, and Sticky bits for rounding.`,
        details:
            `Mantissa 2 (after shift): ${shiftedMant2}\n` +
            `Guard bit (G): ${guardBit}\n` +
            `Round bit (R): ${roundBit}\n` +
            `Sticky bit (S): ${stickyBit}`
    });

    // Step 5: Perform mantissa operation
    const effectiveSubtraction = sign1 !== sign2;
    let resultMantBigInt;
    const mant1BigInt = BigInt('0b' + mant1.padEnd(24, '0').substring(0, 24));
    const mant2BigInt = BigInt('0b' + shiftedMant2.padEnd(24, '0').substring(0, 24));

    if (effectiveSubtraction) {
        resultMantBigInt = mant1BigInt - mant2BigInt;
        if (resultMantBigInt < 0n) {
            resultMantBigInt = -resultMantBigInt;
            sign1 = sign1 === 0 ? 1 : 0; // flip sign
        }
    } else {
        resultMantBigInt = mant1BigInt + mant2BigInt;
    }

    // Convert result back to binary string (25 bits to capture possible overflow)
    let resultMantStr = resultMantBigInt.toString(2).padStart(24, '0');
    let resultSign = sign1;
    let resultExp = exp1;

    steps.push({
        title: effectiveSubtraction ? 'Mantissa Subtraction' : 'Mantissa Addition',
        content: effectiveSubtraction
            ? `Signs differ → subtract mantissas. Result sign: ${resultSign === 0 ? '+' : '-'}`
            : `Signs are the same → add mantissas. Result sign: ${resultSign === 0 ? '+' : '-'}`,
        details:
            `  ${mant1.padEnd(24, '0').substring(0, 24)}\n` +
            `${effectiveSubtraction ? '-' : '+'} ${shiftedMant2.padEnd(24, '0').substring(0, 24)}\n` +
            `${'─'.repeat(26)}\n` +
            `  ${resultMantStr}`
    });

    // Step 6: Normalize
    if (resultMantBigInt === 0n) {
        // IEEE 754: exact zero result is +0, except in round-toward-−∞ (floor) mode → −0
        resultSign = (roundingMethod === 'floor') ? 1 : 0;
        const zeroType = resultSign === 1 ? '-Zero' : '+Zero';
        const zeroResult = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
        steps.push({
            title: 'Result is Zero',
            content: `The mantissa operation resulted in zero.`,
            details: `Result: ${zeroType}`
        });
        return { steps, result: zeroResult };
    }

    const leadingOnePos = resultMantStr.indexOf('1');
    const normalPosition = resultMantStr.length - 24; // where leading 1 should be for a 24-bit mantissa

    let normShift = 0;
    if (resultMantStr.length > 24) {
        // Overflow — need to shift right
        const overflowBits = resultMantStr.length - 24;
        // Move overflow bits to GRS
        for (let i = 0; i < overflowBits; i++) {
            const bitOut = parseInt(resultMantStr[resultMantStr.length - 1 - i], 10);
            stickyBit = stickyBit | roundBit;
            roundBit = guardBit;
            guardBit = bitOut;
        }
        resultMantStr = resultMantStr.substring(0, 24);
        resultExp += overflowBits;
        normShift = overflowBits;
    } else if (leadingOnePos > 0) {
        // Need to shift left to normalize
        resultMantStr = resultMantStr.substring(leadingOnePos);
        resultMantStr = resultMantStr.padEnd(24, '0');
        resultExp -= leadingOnePos;
        normShift = -leadingOnePos;
    }

    steps.push({
        title: 'Normalization',
        content: normShift > 0
            ? `Shifted right ${normShift} position(s) and incremented exponent.`
            : normShift < 0
                ? `Shifted left ${-normShift} position(s) and decremented exponent.`
                : 'No normalization shift needed.',
        details:
            `Normalized mantissa: ${resultMantStr}\n` +
            `Result exponent: ${resultExp} (biased: ${resultExp + BIAS})\n` +
            `GRS after normalization: G=${guardBit} R=${roundBit} S=${stickyBit}`
    });

    // Step 7: Apply rounding
    const isNegative = resultSign === 1;
    const mantissaForRounding = resultMantStr.substring(1).padEnd(MANTISSA_BITS, '0').substring(0, MANTISSA_BITS);
    const { roundedMantissa, roundedUp } = roundWithGRS(mantissaForRounding, guardBit, roundBit, stickyBit, isNegative, roundingMethod);

    steps.push({
        title: 'Rounding',
        content: `Apply ${getMethodName(roundingMethod)} rounding using GRS bits.`,
        details:
            `Mantissa before rounding: ${mantissaForRounding}\n` +
            `GRS bits: G=${guardBit} R=${roundBit} S=${stickyBit}\n` +
            `Rounded up: ${roundedUp ? 'Yes' : 'No'}\n` +
            `Mantissa after rounding:  ${roundedMantissa}`
    });

    // Step 8: Handle rounding overflow (mantissa carry beyond 23 bits)
    let finalMantissa = roundedMantissa;
    let biasedExp = resultExp + BIAS;

    if (finalMantissa.length > MANTISSA_BITS) {
        // Rounding caused overflow — shift right and increment exponent
        finalMantissa = finalMantissa.substring(1, MANTISSA_BITS + 1);
        biasedExp++;
    }

    // Ensure exactly 23 bits
    finalMantissa = finalMantissa.padEnd(MANTISSA_BITS, '0').substring(0, MANTISSA_BITS);

    // Step 9: Check for overflow/underflow
    if (biasedExp >= SPECIAL_EXPONENT) {
        // IEEE 754 overflow: rounding mode determines whether we clamp to max finite
        const clampToMaxFinite =
            roundingMethod === 'truncate' ||
            (roundingMethod === 'ceiling' && resultSign === 1) ||
            (roundingMethod === 'floor'   && resultSign === 0);

        if (clampToMaxFinite) {
            const maxMantissa = '1'.repeat(MANTISSA_BITS);
            const maxResult = buildArithmeticResult(resultSign, SPECIAL_EXPONENT - 1, maxMantissa);
            steps.push({
                title: 'Overflow → Max Finite',
                content: `Exponent overflow (biased: ${biasedExp}), but ${getMethodName(roundingMethod)} ` +
                    `rounding clamps to the largest finite value.`,
                details: `Binary: ${maxResult.formattedBinary}\nHex: 0x${maxResult.hex}\nDecimal: ${maxResult.decimalValue}`
            });
            return { steps, result: maxResult };
        }

        const infResult = buildArithmeticResult(resultSign, SPECIAL_EXPONENT, '00000000000000000000000');
        steps.push({
            title: 'Overflow → Infinity',
            content: `Exponent overflow (biased: ${biasedExp}). Result is ${resultSign === 0 ? '+' : '-'}Infinity.`,
            details: `Binary: ${infResult.formattedBinary}\nHex: 0x${infResult.hex}`
        });
        return { steps, result: infResult };
    }

    if (biasedExp <= 0) {
        // Denormalized or underflow to zero
        if (biasedExp < -MANTISSA_BITS) {
            const zeroResult = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
            steps.push({
                title: 'Underflow → Zero',
                content: 'Exponent underflow beyond representable range. Result is zero.',
                details: `Binary: ${zeroResult.formattedBinary}\nHex: 0x${zeroResult.hex}`
            });
            return { steps, result: zeroResult };
        }

        // Denormalized: shift right and re-round with GRS from shifted-out bits
        const shift = 1 - biasedExp;
        const fullMant = '1' + finalMantissa;
        const paddedMant = fullMant.padEnd(fullMant.length + shift, '0');

        // Extract GRS bits from the bits that fall off the right after the denorm shift
        const kept = paddedMant.substring(0, shift + MANTISSA_BITS); // includes leading zeros + 23 mantissa bits
        const denormMantissa = kept.substring(0, MANTISSA_BITS);
        const denormRemaining = paddedMant.substring(MANTISSA_BITS);

        const denormG = parseInt(denormRemaining[0] || '0', 10);
        const denormR = parseInt(denormRemaining[1] || '0', 10);
        const denormS = denormRemaining.substring(2).includes('1') ? 1 : 0;

        const { roundedMantissa: denormRounded } = roundWithGRS(
            denormMantissa, denormG, denormR, denormS, resultSign === 1, roundingMethod
        );

        finalMantissa = denormRounded.padEnd(MANTISSA_BITS, '0').substring(0, MANTISSA_BITS);
        biasedExp = 0;
    }

    // Build final result
    const result = buildArithmeticResult(resultSign, biasedExp, finalMantissa);

    steps.push({
        title: 'Final Result',
        content: 'Pack the sign, exponent, and mantissa into the IEEE 754 representation.',
        details:
            `Sign: ${resultSign} (${resultSign === 0 ? 'positive' : 'negative'})\n` +
            `Biased Exponent: ${biasedExp} (${biasedExp.toString(2).padStart(8, '0')})\n` +
            `Mantissa: ${finalMantissa}\n\n` +
            `Binary: ${result.formattedBinary}\n` +
            `Hex:    0x${result.hex}\n` +
            `Decimal: ${result.decimalValue}`
    });

    return { steps, result };
}

/**
 * Multiply two IEEE 754 single-precision numbers.
 * 
 * @param {string} op1Str - First operand string
 * @param {string} op2Str - Second operand string
 * @param {string} op1Type - 'decimal' or 'hex'
 * @param {string} op2Type - 'decimal' or 'hex'
 * @param {string} roundingMethod - Rounding method to apply
 * @returns {Object} Step-by-step solution and final result
 */
export function multiplyIEEE754(op1Str, op2Str, op1Type, op2Type, roundingMethod) {
    const steps = [];

    // Step 1: Parse operands
    const op1 = parseOperand(op1Str, op1Type);
    const op2 = parseOperand(op2Str, op2Type);

    steps.push({
        title: 'Parse Operands',
        content: 'Convert both operands to their IEEE 754 single-precision representations.',
        details:
            `Operand 1: ${op1Str} (${op1Type})\n` +
            `  Binary: ${op1.formattedBinary}\n` +
            `  Hex:    0x${op1.hex}\n` +
            `  Sign: ${op1.sign}, Exponent: ${op1.biasedExponent} (unbiased: ${op1.unbiasedExponent})\n\n` +
            `Operand 2: ${op2Str} (${op2Type})\n` +
            `  Binary: ${op2.formattedBinary}\n` +
            `  Hex:    0x${op2.hex}\n` +
            `  Sign: ${op2.sign}, Exponent: ${op2.biasedExponent} (unbiased: ${op2.unbiasedExponent})`
    });

    // Step 2: Handle special cases
    const specialResult = handleMultiplicationSpecialCases(op1, op2, steps);
    if (specialResult) return { steps, result: specialResult };

    // Step 3: Determine result sign (XOR)
    const resultSign = op1.sign ^ op2.sign;

    steps.push({
        title: 'Determine Result Sign',
        content: `XOR the sign bits: ${op1.sign} ⊕ ${op2.sign} = ${resultSign}`,
        details: `Result sign: ${resultSign} (${resultSign === 0 ? 'positive' : 'negative'})`
    });

    // Step 4: Calculate result exponent
    const exp1 = op1.isDenormalized ? -126 : op1.biasedExponent - BIAS;
    const exp2 = op2.isDenormalized ? -126 : op2.biasedExponent - BIAS;
    let resultExp = exp1 + exp2;

    steps.push({
        title: 'Calculate Exponent',
        content: `Add unbiased exponents: ${exp1} + ${exp2} = ${resultExp}`,
        details:
            `Exponent 1: ${exp1} (biased: ${op1.biasedExponent})\n` +
            `Exponent 2: ${exp2} (biased: ${op2.biasedExponent})\n` +
            `Sum: ${resultExp}\n` +
            `Biased result: ${resultExp + BIAS}`
    });

    // Step 5: Multiply mantissas using BigInt for precision
    const implicit1 = op1.biasedExponent === 0 ? '0' : '1';
    const implicit2 = op2.biasedExponent === 0 ? '0' : '1';
    const fullMant1 = implicit1 + op1.mantissaBits; // 24 bits each
    const fullMant2 = implicit2 + op2.mantissaBits;

    const mant1Big = BigInt('0b' + fullMant1);
    const mant2Big = BigInt('0b' + fullMant2);
    const productBig = mant1Big * mant2Big;

    // Product of two 24-bit numbers is at most 48 bits
    let productStr = productBig.toString(2);
    // Pad to at least 47 bits (minimum for 1.x * 1.x = 1.xx...x to 10.xx...x)
    productStr = productStr.padStart(48, '0');

    steps.push({
        title: 'Multiply Mantissas',
        content: `Multiply the full mantissas (with implicit bits) using integer multiplication.`,
        details:
            `Mantissa 1: ${fullMant1} (${mant1Big.toString()})\n` +
            `Mantissa 2: ${fullMant2} (${mant2Big.toString()})\n` +
            `Product:    ${productStr} (${productBig.toString()})\n` +
            `Product bits: ${productStr.length}`
    });

    // Step 6: Normalize the product
    // Find the leading 1
    const leadingOne = productStr.indexOf('1');
    if (leadingOne === -1) {
        // Product is zero
        const zeroResult = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
        steps.push({
            title: 'Result is Zero',
            content: 'Product mantissa is zero.',
            details: `Result: ${resultSign === 0 ? '+' : '-'}0`
        });
        return { steps, result: zeroResult };
    }

    // The "normal" position for the leading 1 is at index (48 - 47) = position 1 if product is in [1,2),
    // or position 0 if product is in [2,4).
    // In our 48-bit representation: positions are numbered from 0.
    // Two 24-bit numbers with implicit 1: product is between 2^46 and 2^48-1.
    // If product >= 2^47, the leading 1 is at bit 47 → need to shift right by 1 → exp++
    // If product is between 2^46 and 2^47-1, leading 1 is at bit 46 → no shift needed

    const normalPosition = 48 - 48; // bit 0 would mean 2^47
    // Let's use actual bit length
    const productBitLength = productStr.length - leadingOne;

    // Expected: 1.xxx × 2^46 means leading 1 at position (48-47) = index in our string
    // If leading 1 is at position (48-48)=0 → product has 48 significant bits → shift right once
    // If leading 1 is at position (48-47)=1 → product has 47 significant bits → no shift needed

    let normShift = 0;
    // Expected leading 1 position = 48 - 47 = 1 (for a 48-bit padded string)
    const expectedLeadingPos = 48 - 47; // = 1
    if (leadingOne < expectedLeadingPos) {
        // Product is >= 2.0 (relative to expected), shift right
        normShift = expectedLeadingPos - leadingOne;
        resultExp += normShift;
    } else if (leadingOne > expectedLeadingPos) {
        // Product is < 1.0 (relative), shift left (for denorm inputs)
        normShift = -(leadingOne - expectedLeadingPos);
        resultExp += normShift; // normShift is negative, so this decrements
    }

    // Extract mantissa bits: skip the leading 1, take next 23 bits
    const afterLeading = productStr.substring(leadingOne + 1);
    const mantissaBitsRaw = afterLeading.padEnd(MANTISSA_BITS + 3, '0'); // +3 for GRS

    const finalMantissaCandidate = mantissaBitsRaw.substring(0, MANTISSA_BITS);
    const guardBit = parseInt(mantissaBitsRaw[MANTISSA_BITS] || '0', 10);
    const roundBit = parseInt(mantissaBitsRaw[MANTISSA_BITS + 1] || '0', 10);
    // Sticky = OR of all remaining bits
    const remainingBits = mantissaBitsRaw.substring(MANTISSA_BITS + 2);
    const stickyBit = remainingBits.includes('1') ? 1 : 0;

    steps.push({
        title: 'Normalization',
        content: normShift > 0
            ? `Product overflowed. Shifted right ${normShift} position(s), incremented exponent.`
            : normShift < 0
                ? `Shifted left ${-normShift} position(s), decremented exponent.`
                : 'Product was already normalized.',
        details:
            `Leading 1 at product bit index: ${leadingOne}\n` +
            `Normalization shift: ${normShift > 0 ? 'right ' + normShift : normShift < 0 ? 'left ' + (-normShift) : 'none'}\n` +
            `Result exponent: ${resultExp} (biased: ${resultExp + BIAS})\n` +
            `Mantissa (23 bits): ${finalMantissaCandidate}\n` +
            `GRS: G=${guardBit} R=${roundBit} S=${stickyBit}`
    });

    // Step 7: Apply rounding
    const isNegative = resultSign === 1;
    const { roundedMantissa, roundedUp } = roundWithGRS(
        finalMantissaCandidate, guardBit, roundBit, stickyBit, isNegative, roundingMethod
    );

    steps.push({
        title: 'Rounding',
        content: `Apply ${getMethodName(roundingMethod)} rounding.`,
        details:
            `Mantissa before: ${finalMantissaCandidate}\n` +
            `GRS: G=${guardBit} R=${roundBit} S=${stickyBit}\n` +
            `Rounded up: ${roundedUp ? 'Yes' : 'No'}\n` +
            `Mantissa after:  ${roundedMantissa}`
    });

    // Step 8: Handle rounding overflow
    let finalMantissa = roundedMantissa;
    let biasedExp = resultExp + BIAS;

    if (finalMantissa.length > MANTISSA_BITS) {
        finalMantissa = finalMantissa.substring(1, MANTISSA_BITS + 1);
        biasedExp++;
    }

    finalMantissa = finalMantissa.padEnd(MANTISSA_BITS, '0').substring(0, MANTISSA_BITS);

    // Step 9: Check overflow/underflow
    if (biasedExp >= SPECIAL_EXPONENT) {
        // IEEE 754 overflow: rounding mode determines whether we clamp to max finite
        const clampToMaxFinite =
            roundingMethod === 'truncate' ||
            (roundingMethod === 'ceiling' && resultSign === 1) ||
            (roundingMethod === 'floor'   && resultSign === 0);

        if (clampToMaxFinite) {
            const maxMantissa = '1'.repeat(MANTISSA_BITS);
            const maxResult = buildArithmeticResult(resultSign, SPECIAL_EXPONENT - 1, maxMantissa);
            steps.push({
                title: 'Overflow → Max Finite',
                content: `Exponent overflow, but ${getMethodName(roundingMethod)} ` +
                    `rounding clamps to the largest finite value.`,
                details: `Binary: ${maxResult.formattedBinary}\nHex: 0x${maxResult.hex}\nDecimal: ${maxResult.decimalValue}`
            });
            return { steps, result: maxResult };
        }

        const infResult = buildArithmeticResult(resultSign, SPECIAL_EXPONENT, '00000000000000000000000');
        steps.push({
            title: 'Overflow → Infinity',
            content: `Exponent overflow. Result is ${resultSign === 0 ? '+' : '-'}Infinity.`,
            details: `Binary: ${infResult.formattedBinary}\nHex: 0x${infResult.hex}`
        });
        return { steps, result: infResult };
    }

    if (biasedExp <= 0) {
        if (biasedExp < -MANTISSA_BITS) {
            const zeroResult = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
            steps.push({
                title: 'Underflow → Zero',
                content: 'Result underflowed to zero.',
                details: `Binary: ${zeroResult.formattedBinary}\nHex: 0x${zeroResult.hex}`
            });
            return { steps, result: zeroResult };
        }

        // Denormalized result: shift right and re-round with GRS from shifted-out bits
        const shift = 1 - biasedExp;
        const fullMant = '1' + finalMantissa;
        const paddedMant = fullMant.padEnd(fullMant.length + shift, '0');

        // Extract GRS bits from the bits that fall off the right after the denorm shift
        const kept = paddedMant.substring(0, shift + MANTISSA_BITS);
        const denormMantissa = kept.substring(0, MANTISSA_BITS);
        const denormRemaining = paddedMant.substring(MANTISSA_BITS);

        const denormG = parseInt(denormRemaining[0] || '0', 10);
        const denormR = parseInt(denormRemaining[1] || '0', 10);
        const denormS = denormRemaining.substring(2).includes('1') ? 1 : 0;

        const { roundedMantissa: denormRounded } = roundWithGRS(
            denormMantissa, denormG, denormR, denormS, resultSign === 1, roundingMethod
        );

        finalMantissa = denormRounded.padEnd(MANTISSA_BITS, '0').substring(0, MANTISSA_BITS);
        biasedExp = 0;
    }

    // Build final result
    const result = buildArithmeticResult(resultSign, biasedExp, finalMantissa);

    steps.push({
        title: 'Final Result',
        content: 'Pack sign, exponent, and mantissa into IEEE 754 format.',
        details:
            `Sign: ${resultSign} (${resultSign === 0 ? 'positive' : 'negative'})\n` +
            `Biased Exponent: ${biasedExp} (${biasedExp.toString(2).padStart(8, '0')})\n` +
            `Mantissa: ${finalMantissa}\n\n` +
            `Binary: ${result.formattedBinary}\n` +
            `Hex:    0x${result.hex}\n` +
            `Decimal: ${result.decimalValue}`
    });

    return { steps, result };
}

// ==================== Internal Helper Functions ====================

/**
 * True if a specialType label represents any kind of NaN
 * (ieee754.js distinguishes 'Quiet NaN' / 'Signaling NaN'; arithmetic
 * treats both the same way, so this checks for either).
 */
function isNaNType(specialType) {
    return specialType === 'NaN' || specialType === 'Quiet NaN' || specialType === 'Signaling NaN';
}

/**
 * Parse an operand string into IEEE 754 components.
 * 
 * @param {string} str - Operand value string
 * @param {string} type - 'decimal' or 'hex'
 * @returns {Object} IEEE 754 components
 */
function parseOperand(str, type) {
    if (type === 'hex') {
        return hexToIEEE754(str);
    }
    return decimalToIEEE754(str);
}

/**
 * Handle special cases for addition (NaN, Inf, Zero).
 * 
 * @returns {Object|null} Result if special case, null otherwise
 */
function handleAdditionSpecialCases(op1, op2, steps) {
    // NaN + anything = NaN
    if (isNaNType(op1.specialType) || isNaNType(op2.specialType)) {
        const result = buildArithmeticResult(0, SPECIAL_EXPONENT, '10000000000000000000000');
        steps.push({
            title: 'Special Case: NaN',
            content: 'One or both operands are NaN. Result is NaN.',
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    const isInf1 = op1.specialType === '+Infinity' || op1.specialType === '-Infinity';
    const isInf2 = op2.specialType === '+Infinity' || op2.specialType === '-Infinity';

    // Inf + (-Inf) = NaN
    if (isInf1 && isInf2 && op1.sign !== op2.sign) {
        const result = buildArithmeticResult(0, SPECIAL_EXPONENT, '10000000000000000000000');
        steps.push({
            title: 'Special Case: +∞ + (-∞) = NaN',
            content: 'Adding positive and negative infinity results in NaN.',
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    // Inf + x = Inf
    if (isInf1) {
        const result = buildArithmeticResult(op1.sign, SPECIAL_EXPONENT, '00000000000000000000000');
        steps.push({
            title: 'Special Case: Infinity',
            content: `Infinity + finite = Infinity.`,
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    if (isInf2) {
        const result = buildArithmeticResult(op2.sign, SPECIAL_EXPONENT, '00000000000000000000000');
        steps.push({
            title: 'Special Case: Infinity',
            content: `Finite + Infinity = Infinity.`,
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    const isZero1 = op1.specialType === '+Zero' || op1.specialType === '-Zero';
    const isZero2 = op2.specialType === '+Zero' || op2.specialType === '-Zero';

    // 0 + 0
    if (isZero1 && isZero2) {
        // -0 + -0 = -0, otherwise +0
        const resultSign = (op1.sign === 1 && op2.sign === 1) ? 1 : 0;
        const result = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
        steps.push({
            title: 'Special Case: Zero + Zero',
            content: `Both operands are zero.`,
            details: `Result: ${resultSign === 0 ? '+' : '-'}0`
        });
        return result;
    }

    // 0 + x = x
    if (isZero1) {
        const result = buildArithmeticResult(op2.sign, op2.biasedExponent, op2.mantissaBits);
        steps.push({
            title: 'Special Case: Zero + x',
            content: `First operand is zero. Result is the second operand.`,
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    if (isZero2) {
        const result = buildArithmeticResult(op1.sign, op1.biasedExponent, op1.mantissaBits);
        steps.push({
            title: 'Special Case: x + Zero',
            content: `Second operand is zero. Result is the first operand.`,
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    return null;
}

/**
 * Handle special cases for multiplication (NaN, Inf, Zero).
 * 
 * @returns {Object|null} Result if special case, null otherwise
 */
function handleMultiplicationSpecialCases(op1, op2, steps) {
    const isNaN1 = isNaNType(op1.specialType);
    const isNaN2 = isNaNType(op2.specialType);
    const isInf1 = op1.specialType === '+Infinity' || op1.specialType === '-Infinity';
    const isInf2 = op2.specialType === '+Infinity' || op2.specialType === '-Infinity';
    const isZero1 = op1.specialType === '+Zero' || op1.specialType === '-Zero';
    const isZero2 = op2.specialType === '+Zero' || op2.specialType === '-Zero';

    // NaN × anything = NaN
    if (isNaN1 || isNaN2) {
        const result = buildArithmeticResult(0, SPECIAL_EXPONENT, '10000000000000000000000');
        steps.push({
            title: 'Special Case: NaN',
            content: 'One or both operands are NaN. Result is NaN.',
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    // Inf × 0 = NaN
    if ((isInf1 && isZero2) || (isZero1 && isInf2)) {
        const result = buildArithmeticResult(0, SPECIAL_EXPONENT, '10000000000000000000000');
        steps.push({
            title: 'Special Case: ∞ × 0 = NaN',
            content: 'Infinity times zero is undefined (NaN).',
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    // Inf × x = Inf (sign = XOR)
    if (isInf1 || isInf2) {
        const resultSign = op1.sign ^ op2.sign;
        const result = buildArithmeticResult(resultSign, SPECIAL_EXPONENT, '00000000000000000000000');
        steps.push({
            title: 'Special Case: Infinity',
            content: `Infinity × non-zero = Infinity with sign ${resultSign === 0 ? '+' : '-'}.`,
            details: `Binary: ${result.formattedBinary}\nHex: 0x${result.hex}`
        });
        return result;
    }

    // 0 × x = 0
    if (isZero1 || isZero2) {
        const resultSign = op1.sign ^ op2.sign;
        const result = buildArithmeticResult(resultSign, 0, '00000000000000000000000');
        steps.push({
            title: 'Special Case: Zero',
            content: `Zero × anything = Zero.`,
            details: `Result: ${resultSign === 0 ? '+' : '-'}0`
        });
        return result;
    }

    return null;
}

/**
 * Build a result object from arithmetic operation components.
 * 
 * @param {number} sign - Sign bit (0 or 1)
 * @param {number} biasedExponent - Biased exponent value
 * @param {string} mantissaBits - 23-bit mantissa string
 * @returns {Object} Arithmetic result
 */
function buildArithmeticResult(sign, biasedExponent, mantissaBits) {
    const exponentBits = biasedExponent.toString(2).padStart(8, '0');
    const fullBinary = `${sign}${exponentBits}${mantissaBits}`;
    const hex = parseInt(fullBinary, 2).toString(16).toUpperCase().padStart(8, '0');
    const decimalValue = ieee754ToDecimal(sign, biasedExponent, mantissaBits);

    let specialType = null;
    let isSpecial = false;

    if (biasedExponent === SPECIAL_EXPONENT) {
        isSpecial = true;
        if (mantissaBits === '00000000000000000000000') {
            specialType = sign === 1 ? '-Infinity' : '+Infinity';
        } else {
            specialType = 'NaN';
        }
    } else if (biasedExponent === 0 && mantissaBits === '00000000000000000000000') {
        isSpecial = true;
        specialType = sign === 1 ? '-Zero' : '+Zero';
    }

    return {
        sign,
        exponentBits,
        mantissaBits,
        hex,
        fullBinary,
        formattedBinary: formatBinary(fullBinary),
        decimalValue,
        isSpecial,
        specialType
    };
}

/**
 * Get human-readable method name for a rounding method key.
 * 
 * @param {string} method - Method key
 * @returns {string} Human-readable name
 */
function getMethodName(method) {
    const names = {
        truncate: 'Truncation (toward zero)',
        ceiling: 'Round Up (toward +∞)',
        floor: 'Round Down (toward −∞)',
        nearestEven: 'Round to Nearest (Ties to Even)'
    };
    return names[method] || method;
}