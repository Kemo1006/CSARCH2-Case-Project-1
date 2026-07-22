# CSARCH2 Simulation Project: Machine 2 - Binary 32-bit Floating-Point Machine

## Machine 2: Binary 32-bit Floating-Point Machine

### Core Features to Implement

#### 1. Decimal to Binary Single-Precision Conversion
**Input:**
  - A decimal number (e.g., -12.75, 3.14159, 0.1)

**Output:**
  - IEEE 754 single-precision representation (32 bits) including:
    - Sign bit (1 bit)
    - Exponent field (8 bits) with bias of 127
    - Mantissa/Significand field (23 bits)
  - Special cases handling:
    - NaN (Not a Number)
    - ±Infinity
    - ±Zero
    - Denormalized numbers

**Display Format:**
  - Binary with proper spacing (e.g., `1 10000010 10011001100110011001101`)
  - Hexadecimal representation (e.g., `0xC14CCCCD`)

---

#### 2. Rounding Methods Demonstration
**Input:**
  - A number in either decimal or binary format
  - Target number of digits/bits for rounding

**Output:** Rounded results using all four IEEE 754 rounding methods:
  1. **Chopping (Truncation)** - Always round toward zero
  2. **Round-Up** - Always round toward +∞
  3. **Round-Down** - Always round toward -∞
  4. **Round-to-Nearest Ties-to-Even** - Default rounding mode

**Implementation Notes:**
  - Must handle both decimal inputs and binary inputs
  - Rounding at arbitrary bit positions
  - Show before/after comparison
  - Demonstrate rounding effects on precision

---

#### 3. Arithmetic Operations with Rounding
**Input:**
  - Operands in either decimal or IEEE hexadecimal format
  - Operation type: Addition or Multiplication
  - Rounding method selection

**Output:**
Step-by-step solution including:
  - Operand conversion to binary
  - Exponent alignment (for addition)
  - Mantissa operations with Guard, Round, and Sticky bits
  - Rounding application
  - Final result in three formats:
    - Binary with proper spacing
    - Hexadecimal
    - Decimal

**Special Cases Handling:**
  - Overflow/Underflow
  - NaN, ±Infinity, ±Zero results
  - Denormalized results

---

## Technical Requirements

### Application Platform
  - Web-based application with Graphical User Interface (GUI)
  - **Programming Language:** [Specify chosen language]
  - **Repository:** GitHub (public or instructor access granted)

### Required Outputs

#### a. Screenshots
Capture program output for all test cases:
  - Normal cases
  - Special cases (NaN, Infinity, zero, denormal)
  - Edge cases (overflow, underflow, boundary values)
  - Various inputs (positive, negative, fractional, large/small)

#### b. Video Walkthrough (5-8 minutes)
  - Upload to YouTube
  - Include link in README.md
  - Demonstrate all features and test cases
  - Show code walkthrough and GUI interactions

#### c. Source Code
  - Complete and well-commented source code
  - Modular architecture with clear separation of concerns
  - Include unit tests

#### d. Deployment Link
  - Live website deployment link
  - Include in GitHub repository "About" / "Website" section

#### e. Project Demo
  - Live demonstration may be required
  - Conducted face-to-face or via Zoom

---