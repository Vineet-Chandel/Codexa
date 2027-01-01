const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const GithubInstallStateSchema = new Schema({
  state: { type: String, required: true, unique: true },
  userId: { type: Schema.Types.ObjectId, ref: 'Users', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
  purpose: {
    type: String,
    enum: ['account', 'project'],
    default: 'project',
    required: true
  },
  returnTo: { type: String, default: '/app/dashboard' },
  expiresAt: { type: Date, required: true },
  used: { type: Boolean, default: false },
  usedAt: { type: Date, default: null }
}, { timestamps: true });

// Auto-expire documents after expiresAt passes
GithubInstallStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
GithubInstallStateSchema.index({ userId: 1, purpose: 1, used: 1 });

module.exports = mongoose.model("GithubInstallState", GithubInstallStateSchema);
