import React from "react";

// Slanted "C" + 4-point spark official CodeSarthi vector mark (cubic Bezier traced)
const CODEXA_C_PATH =
    "M185.72 119.85 C174.57 119.06 160.86 118.62 150.69 123.71 C141.33 128.38 137.67 134.27 132.00 142.51 C128.17 148.09 124.48 153.75 120.64 159.33 C119.24 161.36 117.95 163.55 116.31 165.40 C107.42 175.48 95.13 180.75 81.78 179.61 C73.02 178.86 64.85 173.75 59.91 166.57 C52.75 156.16 40.12 107.28 42.35 94.86 C44.76 81.38 77.44 31.18 87.85 21.53 C93.82 16.00 103.23 11.32 111.45 10.79 C126.09 9.82 138.91 15.95 144.29 30.39 C147.14 38.04 148.89 47.58 152.61 54.69 C158.02 65.03 167.65 70.09 178.95 70.80 C184.30 71.14 190.70 70.95 196.00 70.57 C193.59 62.77 190.82 55.02 188.38 47.21 C182.41 28.13 178.74 9.93 156.06 4.79 C151.39 3.73 146.36 4.00 141.58 4.00 C134.96 4.00 128.34 4.00 121.72 4.00 C113.31 4.00 104.91 4.00 96.50 4.00 C86.33 4.00 76.91 3.35 67.30 7.46 C60.17 10.50 54.05 14.80 48.86 20.58 C37.39 33.36 7.82 77.89 4.97 93.93 C1.73 112.20 16.58 168.91 31.56 179.80 C42.31 187.60 53.21 186.42 65.66 186.42 C77.81 186.42 89.96 186.42 102.10 186.42 C109.75 186.42 117.99 186.99 125.46 185.40 C135.91 183.18 145.48 177.07 152.52 169.14 C154.56 166.83 156.11 164.20 157.85 161.66 C161.30 156.64 164.66 151.56 168.05 146.48 C173.94 137.65 180.12 128.78 185.72 119.85 Z";

const CODEXA_SPARK_PATH =
    "M109.81 53.28 C107.56 58.84 105.44 64.69 102.25 69.87 C92.11 86.31 79.62 91.69 61.69 95.33 C79.47 98.68 90.60 106.68 91.81 125.93 C92.05 129.63 91.82 133.64 91.82 137.37 C93.72 132.67 95.52 127.91 97.96 123.36 C107.32 105.85 121.05 98.53 139.94 95.33 C135.51 94.33 130.63 93.30 126.39 91.30 C115.89 86.33 110.56 76.49 109.82 65.20 C109.55 61.10 109.76 57.36 109.81 53.28 Z";

export const CodexaMark = ({ className = "h-8 w-8", ...props }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 200 190.42"
        fill="none"
        className={className}
        aria-hidden="true"
        {...props}
    >
        <path d={CODEXA_C_PATH} fill="currentColor" />
        <path d={CODEXA_SPARK_PATH} fill="currentColor" />
    </svg>
);

export const CodexaWordmark = ({
    className = "",
    markClassName = "h-[24px] sm:h-[26px] md:h-[28px]",
    textClassName = "text-[27px] sm:text-[30px] md:text-[33px]",
}) => (
    <span className={`inline-flex items-baseline select-none whitespace-nowrap ${className}`}>
        <CodexaMark
            className={`shrink-0 w-auto translate-y-[1px] transition-transform duration-300 group-hover:scale-[1.03] ${markClassName}`}
        />
        <span className="sr-only">C</span>
        <span
            className={`font-wordmark italic font-bold leading-none tracking-[-0.02em] ml-[1px] md:ml-[2px] ${textClassName}`}
        >
            odeSarthi
        </span>
    </span>
);

export default CodexaWordmark;
