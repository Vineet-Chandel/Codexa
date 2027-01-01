//importing the moongoose
const mongoose = require("mongoose");
const { Schema } = mongoose; //“We are extracting the Schema property from the mongoose object and storing it in a variable called Schema.”

const crypto = require("crypto");
const validator = require("validator");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");



const userSchema = new Schema(
    {
        //Authenticationn
        gmail: {
            type: String,
            lowercase: true,
            required: true,
            unique: true,
            trim: true,
            maxLength: 254
        },
        password: {
            type: String,
            required: true,
            trim: true,
            select: false
        },
        termsAccepted: {
            type: Boolean,
            required: true,
            default: false
        },
        isVerified: {
            type: Boolean,
            default: false
        },
        authProvider: {
            type: String,
            enum: ["local", "google", "github"],
            default: "local"
        },
        googleId: {
            type: String,
            default: null
        },
        tokenVersion: {
            type: Number,
            default: 0
        },

        //Identity
        firstName: {
            type: String,
            required: true,
            minLength: 1,
            maxLength: 50,
            trim: true
        },
        middleName: {
            type: String,
            trim: true
        },
        lastName: {
            type: String,
            required: true,
            minLength: 1,
            maxLength: 50,
            trim: true

        },
        username: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            unique: true
        },
        age: {
            type: Number,
            min: 10,

        },
        gender: {
            type: String,

            validate(value) {
                if (!["male", "female", "other"].includes(value)) {
                    throw new Error("Gender data is not valid");
                }
            },
        },
        photoUrl: {
            url: {
                type: String,
                default: "https://geographyandyou.com/images/user-profile.png",
            },
            id: {
                type: String,
                default: null
            },
        },
        about: {
            type: String,
            default: "Complete your profile to show your about here !!",
        },
        college: {
            type: String,

        },
        skills: {
            type: [Schema.Types.Mixed],
            default: [],
            get: function (skills) {
                if (!Array.isArray(skills)) return [];
                return skills.map(skill => {
                    if (typeof skill === "string") {
                        if (skill === "No skills added yet") return null;
                        return { name: skill, category: null };
                    }
                    if (skill && typeof skill === "object" && skill.name) {
                        return {
                            name: String(skill.name).trim(),
                            category: skill.category ? String(skill.category).trim().toLowerCase() : null
                        };
                    }
                    return null;
                }).filter(Boolean);
            }
        },
        profession: {
            type: String,

        },
        dateOfPasswordChange: {
            type: Date,
            default: null
        },
        isAdmin: {
            type: Boolean,
            default: false
        },
        tier: {
            type: String,
            enum: ["Saarthi Free", "Saarthi Pro", "Saarthi Team"],
            default: "Saarthi Free"
        },
        lastActiveAt: {
            type: Date,
            default: null,
            index: true
        },
        lastSeenAt: {
            type: Date,
            default: null
        },
        github: {
            connected: {
                type: Boolean,
                default: false
            },
            status: {
                type: String,
                enum: ["connected", "disconnected", "suspended", "revoked"],
                default: "disconnected"
            },
            githubId: {
                type: String,
                default: null
            },
            username: {
                type: String,
                default: null,
                trim: true
            },
            displayName: {
                type: String,
                default: null,
                trim: true
            },
            avatarUrl: {
                type: String,
                default: null
            },
            profileUrl: {
                type: String,
                default: null
            },
            installationId: {
                type: Number,
                default: null,
                index: true
            },
            accountType: {
                type: String,
                enum: ["User", "Organization", null],
                default: null
            },
            repoSelection: {
                type: String,
                enum: ["all", "selected", null],
                default: null
            },
            connectedAt: {
                type: Date,
                default: null
            },
            lastSyncedAt: {
                type: Date,
                default: null
            },
            accessTokenEncrypted: {
                type: {
                    ciphertext: { type: String },
                    iv: { type: String },
                    authTag: { type: String },
                    keyVersion: { type: Number, default: 1 }
                },
                default: null,
                select: false
            },
            refreshTokenEncrypted: {
                type: {
                    ciphertext: { type: String },
                    iv: { type: String },
                    authTag: { type: String },
                    keyVersion: { type: Number, default: 1 }
                },
                default: null,
                select: false
            },
            tokenExpiresAt: {
                type: Date,
                default: null,
                select: false
            }
        }
    },
    {
        timestamps: true,
        toJSON: { getters: true },
        toObject: { getters: true }
    }
);

userSchema.index(
    { "github.githubId": 1 },
    {
        unique: true,
        partialFilterExpression: { "github.githubId": { $type: "string" } }
    }
);

userSchema.index(
    { googleId: 1 },
    {
        unique: true,
        partialFilterExpression: { googleId: { $type: "string" } }
    }
);


userSchema.methods.getJWT = async function () {
    const user = this;

    const token = await jwt.sign(
        {
            _id: user._id.toString(),
            jti: crypto.randomUUID(),
            tv: Number(user.tokenVersion || 0),
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "8h",
            issuer: "codexa",
            audience: "codexa-app",
        }
    );

    return token;
};

//Password validation 
userSchema.methods.validatePassword = async function (passwordInputByUser) {
    const user = this;
    const passwordHash = user.password;
    const isPasswordValid = await bcrypt.compare(
        passwordInputByUser,
        passwordHash
    );

    return isPasswordValid;
};

module.exports = mongoose.model("Users", userSchema, "Users");