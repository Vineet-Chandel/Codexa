const validator = require("validator");
const {
    weakPatterns,
    evaluatePasswordStrength,
    assertStrongPassword,
} = require("./passwordPolicy");

const validateSignUpData = (data) => {
    const { firstName, middleName, lastName, gmail, password, username, termsAccepted } = data || {};

    if (
        typeof firstName !== "string" ||
        typeof lastName !== "string" ||
        firstName.trim().length < 2 ||
        lastName.trim().length < 2
    ) {
        throw new Error("Please enter a valid first and last name (at least 2 characters each).");
    }
    if (firstName.trim().length > 50 || lastName.trim().length > 50) {
        throw new Error("Names must be 50 characters or fewer.");
    }
    if (typeof gmail !== "string" || !validator.isEmail(gmail.trim())) {
        throw new Error("Email is not valid!");
    }
    if (typeof username !== "string" || !validator.matches(username.trim().toLowerCase(), /^[a-z0-9._]{3,20}$/)) {
        throw new Error("Please enter a valid username using lowercase letters, numbers, underscores, or dots (3-20 characters).");
    }
    assertStrongPassword(password, {
        firstName: firstName.trim(),
        middleName: typeof middleName === "string" ? middleName.trim() : "",
        lastName: lastName.trim(),
        username: username.trim().toLowerCase(),
        gmail: gmail.trim().toLowerCase(),
    });
    if (!termsAccepted) {
        throw new Error("You must accept the terms and conditions");
    }
};

const validateEditProfileData = (req) => {
    const allowedEditFields = [
        "firstName",
        "lastName",
        "middleName",
        "photoUrl",
        "gender",
        "age",
        "about",
        "skills",
        "profession",
        "college",
    ];

    const isEditAllowed = Object.keys(req.body || {}).every((field) =>
        allowedEditFields.includes(field)
    );

    if (!isEditAllowed) {
        throw new Error("Invalid edit fields");
    }

    const { age, gender } = req.body;

    if (age !== undefined && age <= 10) {
        throw new Error("Age must be greater than 10");
    }

    if (gender && !["male", "female", "other"].includes(gender)) {
        throw new Error("Please specify your gender properly");
    }

    return true;
};

module.exports = {
    validateSignUpData,
    validateEditProfileData,
    weakPatterns,
    evaluatePasswordStrength,
    assertStrongPassword,
};
