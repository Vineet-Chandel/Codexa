export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_BYTES = 72;

const WEAK_TERMS = [
  "password", "passw0rd", "passphrase", "secret", "changeme", "default",
  "letmein", "welcome", "login", "signin", "signup", "access", "master",
  "admin", "administrator", "root", "superuser", "sysadmin", "guest", "user",
  "test", "testing", "demo", "sample", "system", "security", "account",
  "qwerty", "qwertz", "azerty", "qwertyuiop", "asdfgh", "asdfghjkl",
  "zxcvbn", "zxcvbnm", "qazwsx", "1q2w3e", "1qaz2wsx", "zaq12wsx",
  "poiuyt", "lkjhgf", "mnbvcx", "1qaz", "2wsx", "3edc", "4rfv",
  "hellohello", "iloveyou", "trustno1", "sunshine", "freedom", "whatever",
  "starwars", "princess", "hunter2", "flower", "shadow", "dragon", "monkey",
  "football", "cricket", "soccer", "basketball", "baseball",
  "avatar", "batman", "superman", "spiderman", "harrypotter", "ironman",
  "liverpool", "chelsea", "arsenal", "barcelona", "madrid",
  "india", "summer", "winter", "spring", "autumn",
  "january", "february", "march", "april", "june", "july", "august",
  "september", "october", "november", "december",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "john", "michael", "david", "james", "daniel", "robert", "jennifer",
  "rahul", "rohit", "ankit", "aman", "amit", "priya", "neha", "pooja",
  "codexa", "codesarthi", "codexain", "shastra", "devconnect",
];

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
  let out = "";
  for (const ch of lowered) {
    if (LEET_MAP[ch]) {
      out += LEET_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    }
  }
  return out;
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
    const bothAlpha = prev >= 97 && prev <= 122 && curr >= 97 && curr <= 122;
    const bothDigit = prev >= 48 && prev <= 57 && curr >= 48 && curr <= 57;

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
    if (asc >= runLength || desc >= runLength) return true;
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
  const tokens = new Set();
  const addToken = (raw, label) => {
    const fullClean = normalizeForComparison(raw);
    const cleaned = fullClean.replace(/[0-9]+$/g, "");
    if (fullClean.length >= 3) {
      tokens.add(JSON.stringify({ token: fullClean, label }));
    }
    if (cleaned.length >= 3 && cleaned !== fullClean) {
      tokens.add(JSON.stringify({ token: cleaned, label }));
    }
  };

  const fields = [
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

  for (const field of fields) {
    if (typeof field.value !== "string" || !field.value.trim()) continue;
    addToken(field.value, field.label);
    for (const part of field.value.split(/[^A-Za-z0-9]+/).filter(Boolean)) {
      addToken(part, field.label);
    }
  }

  if (context.firstName && context.lastName) {
    const first = normalizeForComparison(context.firstName);
    const last = normalizeForComparison(context.lastName);
    if (first.length >= 2 && last.length >= 2) {
      tokens.add(JSON.stringify({ token: `${first}${last}`, label: "full name" }));
      tokens.add(JSON.stringify({ token: `${last}${first}`, label: "full name" }));
    }
  }

  return Array.from(tokens).map((item) => JSON.parse(item));
}

export function evaluatePasswordStrength(password, context = {}) {
  if (typeof password !== "string" || !password.length) {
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
        noWhitespaceEdge: true,
        noPersonalInfo: true,
        noCommonPattern: true,
        noSequenceOrRepeat: true,
      },
      matchedPersonalLabels: [],
      errors: [],
    };
  }

  const byteLength = new TextEncoder().encode(password).length;
  const minLength = password.length >= MIN_PASSWORD_LENGTH;
  const maxBytes = byteLength <= MAX_PASSWORD_BYTES;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
  const noWhitespaceEdge =
    password === password.trim() && !/[\x00-\x1F\x7F]/.test(password);

  const normalized = normalizeForComparison(password);
  const rawAlphaNum = password.toLowerCase().replace(/[^a-z0-9]/g, "");

  const matchedWeak = WEAK_TERMS.some((term) => {
    const normTerm = normalizeForComparison(term);
    return (
      normTerm.length >= 3 &&
      (normalized.includes(normTerm) || rawAlphaNum.includes(term.toLowerCase()))
    );
  });

  const hasShortRepeatChunk = /^(.{1,4})\1{2,}$/i.test(rawAlphaNum);
  const noSequenceOrRepeat =
    !hasSequentialRun(password, 4) &&
    !hasRepeatedRun(password, 4) &&
    !hasShortRepeatChunk;

  const matchedPersonalLabels = new Set();
  for (const { token, label } of extractPersonalTokens(context)) {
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

  const errors = [];
  if (!minLength) errors.push(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (!maxBytes) errors.push(`Keep password at ${MAX_PASSWORD_BYTES} bytes or fewer.`);
  if (!noWhitespaceEdge) errors.push("Avoid leading/trailing spaces or control characters.");
  if (!hasLower) errors.push("Add a lowercase letter.");
  if (!hasUpper) errors.push("Add an uppercase letter.");
  if (!hasNumber) errors.push("Add a number.");
  if (!hasSymbol) errors.push("Add a special character.");
  if (!noPersonalInfo) {
    errors.push(`Cannot contain your ${Array.from(matchedPersonalLabels).join(", ")}.`);
  }
  if (matchedWeak) errors.push("Avoid common or predictable words.");
  if (!noSequenceOrRepeat) errors.push("Avoid repeated or sequential characters (1234, abcd, aaaa).");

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
    noSequenceOrRepeat;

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
    matchedPersonalLabels: Array.from(matchedPersonalLabels),
    errors,
  };
}
