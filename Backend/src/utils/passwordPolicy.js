const validator = require("validator");

const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_BYTES = 72; // Bcrypt truncates silently beyond 72 bytes

// Expanded blocklist of predictable passwords & dictionary roots (matched after leetspeak & separator normalization)
const WEAK_TERMS = [
    // Common password roots
    "password", "passw0rd", "passphrase", "secret", "changeme", "default",
    "letmein", "welcome", "login", "signin", "signup", "access", "master",
    "admin", "administrator", "root", "superuser", "sysadmin", "guest", "user",
    "test", "testing", "demo", "sample", "system", "security", "account",

    // Keyboard walks
    "qwerty", "qwertz", "azerty", "qwertyuiop", "asdfgh", "asdfghjkl",
    "zxcvbn", "zxcvbnm", "qazwsx", "1q2w3e", "1qaz2wsx", "zaq12wsx",
    "poiuyt", "lkjhgf", "mnbvcx", "1qaz", "2wsx", "3edc", "4rfv",

    // Doubled / common fillers
    "hellohello", "iloveyou", "trustno1", "sunshine", "freedom", "whatever",
    "starwars", "princess", "hunter2", "flower", "shadow", "dragon", "monkey",
    "football", "cricket", "soccer", "basketball", "baseball",
    "avatar", "batman", "superman", "spiderman", "harrypotter", "ironman",
    "liverpool", "chelsea", "arsenal", "barcelona", "madrid",
    "india", "summer", "winter", "spring", "autumn",

    // Calendar words
    "january", "february", "march", "april", "june", "july", "august",
    "september", "october", "november", "december",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",

    // Common first names
    "john", "michael", "david", "james", "daniel", "robert", "jennifer",
    "rahul", "rohit", "ankit", "aman", "amit", "priya", "neha", "pooja",

    // Platform/brand terms
    "codexa", "codesarthi", "codexain", "shastra", "devconnect",
];

// Kept for backward compatibility where older code expects an array export
const weakPatterns = WEAK_TERMS;

const LEET_MAP = {
    "@": "a",
    "4": "a",
    "0": "o",
    "1": "i",
    "!": "i",
    "|": "i",
    "3": "e",
    "5": "s",
    "$": "s",
    "7": "t",
    "8": "b",
    "9": "g",
    "6": "g",
    "+": "t",
};

function normalizeForComparison(input) {
    if (typeof input !== "string") return "";
    const lowered = input.toLowerCase();
    let mapped = "";
    for (const ch of lowered) {
        if (LEET_MAP[ch]) {
            mapped += LEET_MAP[ch];
        } else if (/[a-z0-9]/.test(ch)) {
            mapped += ch;
        }
    }
    return mapped;
}

function reverseString(str) {
    return str.split("").reverse().join("");
}

function hasSequentialRun(str, runLength = 4) {
    const lower = str.toLowerCase();
    let asc = 1;
    let desc = 1;
    for (let i = 1; i < lower.length; i += 1) {
        const prev = lower.charCodeAt(i - 1);
        const curr = lower.charCodeAt(i);
        const bothAlpha =
            prev >= 97 && prev <= 122 && curr >= 97 && curr <= 122;
        const bothDigit =
            prev >= 48 && prev <= 57 && curr >= 48 && curr <= 57;

        if ((bothAlpha || bothDigit) && curr === prev + 1) {
            asc += 1;
            desc = 1;
        } else if ((bothAlpha || bothDigit) && curr === prev - 1) {
            desc += 1;
            asc = 1;
        } else {
            asc = 1;
            desc = 1;
        }

        if (asc >= runLength || desc >= runLength) {
            return true;
        }
    }
    return false;
}

function hasRepeatedRun(str, runLength = 4) {
    let count = 1;
    const lower = str.toLowerCase();
    for (let i = 1; i < lower.length; i += 1) {
        if (lower[i] === lower[i - 1]) {
            count += 1;
            if (count >= runLength) return true;
        } else {
            count = 1;
        }
    }
    return false;
}

function extractPersonalTokens(context = {}) {
    const rawValues = [
        context.firstName,
        context.middleName,
        context.lastName,
        context.username,
    ];

    if (typeof context.gmail === "string" && context.gmail.includes("@")) {
        rawValues.push(context.gmail.split("@")[0]);
    }
    if (typeof context.email === "string" && context.email.includes("@")) {
        rawValues.push(context.email.split("@")[0]);
    }

    const tokens = new Set();

    const addToken = (raw, label) => {
        const cleaned = normalizeForComparison(raw).replace(/[0-9]+$/g, "");
        const fullClean = normalizeForComparison(raw);
        if (fullClean.length >= 3) {
            tokens.add(JSON.stringify({ token: fullClean, label }));
        }
        if (cleaned.length >= 3 && cleaned !== fullClean) {
            tokens.add(JSON.stringify({ token: cleaned, label }));
        }
    };

    const labelledFields = [
        { value: context.firstName, label: "first name" },
        { value: context.middleName, label: "middle name" },
        { value: context.lastName, label: "last name" },
        { value: context.username, label: "username" },
        {
            value:
                typeof (context.gmail || context.email) === "string"
                    ? (context.gmail || context.email).split("@")[0]
                    : "",
            label: "email address",
        },
    ];

    for (const field of labelledFields) {
        if (typeof field.value !== "string" || !field.value.trim()) continue;
        addToken(field.value, field.label);
        const parts = field.value.split(/[^A-Za-z0-9]+/).filter(Boolean);
        for (const part of parts) {
            addToken(part, field.label);
        }
    }

    // Combined first + last name check
    if (rawValues[0] && rawValues[2]) {
        const first = normalizeForComparison(rawValues[0]);
        const last = normalizeForComparison(rawValues[2]);
        if (first.length >= 2 && last.length >= 2) {
            tokens.add(JSON.stringify({ token: `${first}${last}`, label: "full name" }));
            tokens.add(JSON.stringify({ token: `${last}${first}`, label: "full name" }));
        }
    }

    return Array.from(tokens).map((item) => JSON.parse(item));
}

function evaluatePasswordStrength(password, context = {}) {
    if (typeof password !== "string") {
        return {
            valid: false,
            score: 0,
            label: "Weak",
            checks: {
                minLength: false,
                maxBytes: true,
                lowercase: false,
                uppercase: false,
                number: false,
                symbol: false,
                noWhitespaceEdge: false,
                noPersonalInfo: true,
                noCommonPattern: true,
                noSequenceOrRepeat: true,
            },
            errors: ["Password must be a valid string."],
        };
    }

    const byteLength = Buffer.byteLength(password, "utf8");
    const hasLower = /[a-z]/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
    const noControlChars = !/[\x00-\x1F\x7F]/.test(password);
    const noWhitespaceEdge =
        password.length > 0 && password === password.trim() && noControlChars;
    const minLength = password.length >= MIN_PASSWORD_LENGTH;
    const maxBytes = byteLength <= MAX_PASSWORD_BYTES;

    const normalized = normalizeForComparison(password);
    const rawAlphaNum = password.toLowerCase().replace(/[^a-z0-9]/g, "");

    const matchedWeak = WEAK_TERMS.some((term) => {
        const normTerm = normalizeForComparison(term);
        return (
            normTerm.length >= 3 &&
            (normalized.includes(normTerm) || rawAlphaNum.includes(term.toLowerCase()))
        );
    });

    const hasSeq = hasSequentialRun(password, 4);
    const hasRep = hasRepeatedRun(password, 4);
    // Reject obvious year-only / repeated short chunk patterns like "ab12ab12"
    const hasShortRepeatChunk = /^(.{1,4})\1{2,}$/i.test(rawAlphaNum);
    const noSequenceOrRepeat = !hasSeq && !hasRep && !hasShortRepeatChunk;

    const personalTokens = extractPersonalTokens(context);
    const matchedPersonalLabels = new Set();
    for (const { token, label } of personalTokens) {
        if (token.length < 3) continue;
        const rev = reverseString(token);
        if (
            normalized.includes(token) ||
            rawAlphaNum.includes(token) ||
            (token.length >= 4 && (normalized.includes(rev) || rawAlphaNum.includes(rev)))
        ) {
            matchedPersonalLabels.add(label);
        }
    }
    const noPersonalInfo = matchedPersonalLabels.size === 0;

    // Also enforce validator.isStrongPassword baseline with our stricter length
    const meetsBaseline = validator.isStrongPassword(password, {
        minLength: MIN_PASSWORD_LENGTH,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 1,
    });

    const errors = [];
    if (!minLength) {
        errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    }
    if (!maxBytes) {
        errors.push(`Password must be at most ${MAX_PASSWORD_BYTES} bytes long.`);
    }
    if (!noWhitespaceEdge) {
        errors.push("Password cannot start or end with spaces or contain control characters.");
    }
    if (!hasLower) {
        errors.push("Password must include at least one lowercase letter.");
    }
    if (!hasUpper) {
        errors.push("Password must include at least one uppercase letter.");
    }
    if (!hasNumber) {
        errors.push("Password must include at least one number.");
    }
    if (!hasSymbol) {
        errors.push("Password must include at least one special character.");
    }
    if (!noPersonalInfo) {
        errors.push(
            `Password cannot contain your ${Array.from(matchedPersonalLabels).join(", ")}.`
        );
    }
    if (matchedWeak) {
        errors.push("Password contains a common or easily guessed word or pattern.");
    }
    if (!noSequenceOrRepeat) {
        errors.push("Password cannot contain repeated or sequential characters (e.g., 1234, abcd, aaaa).");
    }

    let score = 0;
    if (minLength) score += 1;
    if (password.length >= 14) score += 1;
    if (hasLower && hasUpper) score += 1;
    if (hasNumber && hasSymbol) score += 1;
    if (noPersonalInfo && !matchedWeak && noSequenceOrRepeat) score += 1;
    if (!noPersonalInfo || matchedWeak || !noSequenceOrRepeat) {
        score = Math.min(score, 2);
    }

    const valid =
        minLength &&
        maxBytes &&
        noWhitespaceEdge &&
        hasLower &&
        hasUpper &&
        hasNumber &&
        hasSymbol &&
        noPersonalInfo &&
        !matchedWeak &&
        noSequenceOrRepeat &&
        meetsBaseline;

    const label =
        score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : score === 4 ? "Strong" : "Very Strong";

    return {
        valid,
        score,
        label,
        checks: {
            minLength,
            maxBytes,
            lowercase: hasLower,
            uppercase: hasUpper,
            number: hasNumber,
            symbol: hasSymbol,
            noWhitespaceEdge,
            noPersonalInfo,
            noCommonPattern: !matchedWeak,
            noSequenceOrRepeat,
        },
        errors,
    };
}

function assertStrongPassword(password, context = {}) {
    const result = evaluatePasswordStrength(password, context);
    if (!result.valid) {
        const err = new Error(result.errors[0] || "Please enter a stronger password.");
        err.statusCode = 400;
        err.passwordErrors = result.errors;
        throw err;
    }
    return result;
}

module.exports = {
    MIN_PASSWORD_LENGTH,
    MAX_PASSWORD_BYTES,
    weakPatterns,
    normalizeForComparison,
    evaluatePasswordStrength,
    assertStrongPassword,
};
