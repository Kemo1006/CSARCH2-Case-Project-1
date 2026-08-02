# IEEE 754 Binary32 Floating-Point Simulator

> CSARCH2 (Computer Architecture 2) — Case Project 1: Binary 32-bit Floating-Point Machine

An interactive web-based IEEE 754 single-precision floating-point simulator featuring decimal-to-binary conversion, rounding methods demonstration, and arithmetic operations with step-by-step solutions.

---

## Features

### 1. Decimal to IEEE 754 Converter

Converts decimal numbers to their IEEE 754 single-precision (Binary32) representation with a visual 32-bit breakdown.

- **Input:** Decimal numbers (e.g., `-12.75`, `3.14159`, `1.1754944e-38`, `3.4028235e+38`)
- **Output:**
  - Color-coded bit visualizer — **red** (sign), **blue** (exponent), **green** (mantissa)
  - Formatted binary with proper spacing (`S EEEEEEEE MMMMMMMMMMMMMMMMMMMMMMM`)
  - Hexadecimal representation
  - Detailed breakdown of sign, biased/unbiased exponent, and significand
- **Special value support:** `NaN`, `SNaN` (Signaling NaN), `QNaN` (Quiet NaN), `Infinity`, `-Infinity`, `±0`
- **Edge cases:** Denormalized numbers, smallest/largest normalized values, overflow to infinity

### 2. Rounding Methods Demonstration

Compares all four IEEE 754 rounding modes side by side in a comparison table.

| Mode | Description |
|------|-------------|
| Truncation | Round toward zero (chopping) |
| Round Up (Ceiling) | Round toward +∞ |
| Round Down (Floor) | Round toward −∞ |
| Round to Nearest, Ties to Even | Default IEEE 754 rounding (banker's rounding) |

- Supports both **decimal** and **binary** input modes
- Configurable precision (digits/bits after the point)
- Shows before/after comparison with change indicators

### 3. Arithmetic Operations

Performs IEEE 754 addition and multiplication with full step-by-step solutions displayed in an expandable accordion.

- **Operations:** Addition (+) and Multiplication (×)
- **Input formats:** Decimal or IEEE 754 hexadecimal for each operand
- **Step-by-step breakdown:**
  1. Operand parsing to IEEE 754
  2. Exponent alignment (for addition)
  3. Mantissa operations with Guard, Round, and Sticky (GRS) bits
  4. Normalization
  5. Rounding application (all four methods available)
  6. Overflow/underflow detection
  7. Final result packing
- **Result formats:** Binary, hexadecimal, and decimal
- **Special case handling:** NaN propagation, ±Infinity arithmetic, zero operations

### Export

All three calculators support **Export as Text** — download the results as a `.txt` file for documentation or submission.

---

## Technology Stack

| Technology | Role | Rationale |
|------------|------|-----------|
| **HTML5** | Structure & Semantics | Provides the structural foundation and semantic markup for the web-based GUI. Accessible through any modern browser without installation. |
| **CSS3** | Styling & Design | Powers the premium dark-themed design with glassmorphism effects, smooth CSS animations, animated background particles, and responsive layouts from desktop to mobile. |
| **JavaScript** (ES Modules) | Logic & Computation | Handles all IEEE 754 conversion, rounding, and arithmetic logic. |

### Why Vanilla JavaScript?

- **Zero dependencies** — runs natively in the browser with no build step or framework overhead
- **`Float32Array` + `DataView` APIs** — provides hardware-accurate IEEE 754 single-precision conversion using the FPU directly
- **ES module system** — enables clean separation of concerns across focused modules
- **`BigInt` support** — enables precise 48-bit mantissa multiplication without overflow
- **Instant load** — no bundling, transpiling, or package installation required

### Design Details

- **Typography:** [Inter](https://fonts.google.com/specimen/Inter) for UI text, [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) for code and binary display
- **Visual effects:** Animated background particles, glassmorphism cards with `backdrop-filter: blur()`, gradient accents
- **Bit visualization:** Color-coded interactive cells — red (sign), blue (exponent), green (mantissa) with hover animations
- **Responsive:** Adapts from desktop to mobile with CSS Grid/Flexbox and media queries

---

## How to Run

Since the project uses ES modules (`import`/`export`), you need to serve it via a local HTTP server:

```bash
# Option 1: Python (built-in)
python -m http.server 8000

# Option 2: Node.js
npx serve .

# Option 3: VS Code
# Install the "Live Server" extension and click "Go Live"
```

Then open `http://localhost:8000` in your browser.

> **Note:** Opening `index.html` directly via `file://` will not work due to CORS restrictions on ES module imports.

### Running the Unit Tests

The unit test suite lives in `test.html` — open it in your browser (same local-server setup as above) to see a visual pass/fail breakdown of all 76 tests.

For a quick command-line check (e.g. before committing, or in CI) without needing a browser at all, use the included Node runner instead:

```bash
node run-tests.mjs
```

It extracts and runs the same test logic as `test.html` and prints a pass/fail summary, exiting with code `1` if any test fails.

---

## Project Structure

```
CSARCH2-Case-Project-1/
├── index.html              # Main application page
├── css/
│   └── style.css           # Complete design system and styles
├── js/
│   ├── ieee754.js          # IEEE 754 conversion module (decimal ↔ binary ↔ hex)
│   ├── rounding.js         # Rounding methods module (all 4 IEEE 754 modes + GRS)
│   ├── arithmetic.js       # Arithmetic operations module (addition & multiplication)
│   └── ui.js               # UI controller (DOM, tabs, rendering, export)
├── README.md               # Project documentation
├── TO-DO.md                # Project specifications and requirements
├── test.html               # Browser-based unit test suite (76 tests)
└── run-tests.mjs           # Command-line runner for the same test suite
```

### Module Architecture

```
ui.js (UI Controller)
 ├── ieee754.js   — decimalToIEEE754(), hexToIEEE754(), ieee754ToDecimal()
 ├── rounding.js  — roundAllMethods(), roundWithGRS()
 └── arithmetic.js — addIEEE754(), multiplyIEEE754()
                      ├── ieee754.js (operand parsing)
                      └── rounding.js (GRS rounding)
```

---

## Course Information

**CSARCH2** — Computer Architecture 2  
Case Project 1: Binary 32-bit Floating-Point Machine