
import mongoose, { Schema, model } from "mongoose";
import type { LeaderboardEntry, UserAnalysis } from "@gssoc-tracker/core";

interface ILeaderboardEntry extends Omit<LeaderboardEntry, "rank"> {
  rank?: number;
}

interface IUserAnalysis extends Omit<UserAnalysis, "rank"> {
  rank?: number | null;
}

const LeaderboardEntrySchema: Schema = new Schema(
  {
    username: { type: String, required: true, unique: true, index: true },
    score: { type: Number, required: true },
    rank: { type: Number },
    prCount: { type: Number, required: true, default: 0 },
    flaggedPrCount: { type: Number, required: true, default: 0 },
    trackerScore: { type: Number },
    confidence: {
      type: String,
      required: true,
      enum: ["HIGH", "MEDIUM", "LOW", "SUSPICIOUS"],
      default: "MEDIUM"
    },
    confidenceReasons: { type: [String], default: [] },
    githubScannedAt: { type: String },
    updatedAt: { type: String, required: true }
  },
  {
    timestamps: true
  }
);

LeaderboardEntrySchema.index({ githubScannedAt: 1, rank: 1 });

const UserAnalysisSchema: Schema = new Schema(
  {
    username: { type: String, required: true, unique: true, index: true },
    totalScore: { type: Number, required: true },
    rank: { type: Number },
    confidence: {
      type: String,
      required: true,
      enum: ["HIGH", "MEDIUM", "LOW", "SUSPICIOUS"],
      default: "MEDIUM"
    },
    confidenceReasons: { type: [String], default: [] },
    mergedPrCount: { type: Number, required: true, default: 0 },
    officialMergedPrCount: { type: Number, required: true, default: 0 },
    skippedPrCount: { type: Number, required: true, default: 0 },
    flaggedPrCount: { type: Number, required: true, default: 0 },
    officialProjectsChecked: { type: Number, required: true, default: 0 },
    generatedAt: { type: String, required: true },
    prs: { type: [Object], required: true, default: [] }
  },
  {
    timestamps: true
  }
);

export const LeaderboardEntryModel =
  (mongoose.models.LeaderboardEntry as mongoose.Model<ILeaderboardEntry>) ||
  model<ILeaderboardEntry>("LeaderboardEntry", LeaderboardEntrySchema);

export const UserAnalysisModel =
  (mongoose.models.UserAnalysis as mongoose.Model<IUserAnalysis>) ||
  model<IUserAnalysis>("UserAnalysis", UserAnalysisSchema);

