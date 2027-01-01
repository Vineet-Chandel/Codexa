const mongoose = require("mongoose");
const { Schema } = mongoose;

const RESEARCH_STATUS_ENUM = [
    "NOT_STARTED",
    "SEARCHING",
    "SOURCES_RETRIEVED",
    "EXTRACTING",
    "EVALUATING",
    "SYNTHESIZING",
    "VERIFYING",
    "COMPLETED",
    "PARTIALLY_COMPLETED",
    "FAILED",
];

const ResearchRecordSchema = new Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BotConversation",
            required: true,
            index: true,
        },
        messageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BotMessage",
            default: null,
            index: true,
        },
        query: {
            type: String,
            required: true,
        },
        researchMode: {
            type: String,
            enum: ["none", "quick", "deep"],
            default: "quick",
        },
        researchStatus: {
            type: String,
            enum: RESEARCH_STATUS_ENUM,
            default: "NOT_STARTED",
            index: true,
        },
        isVolatileDomain: {
            type: Boolean,
            default: false,
        },
        searchQueries: {
            type: [String],
            default: [],
        },
        providersAttempted: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        providerUsed: {
            type: String,
            default: null,
        },
        jurisdictionCoverage: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        retrievalDiagnostics: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        executionTrace: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        sources: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        evidence: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        citationMappings: {
            type: [Schema.Types.Mixed],
            default: [],
        },
        reportSnapshot: {
            type: Schema.Types.Mixed,
            default: null,
        },
        sourceVersionHash: {
            type: String,
            default: null,
        },
        retrievedAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true },
);

ResearchRecordSchema.index({ userId: 1, retrievedAt: -1 });
ResearchRecordSchema.index({ conversationId: 1, messageId: 1 });

module.exports = mongoose.model("ResearchRecord", ResearchRecordSchema, "research_records");
