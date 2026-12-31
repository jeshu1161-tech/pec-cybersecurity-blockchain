const mongoose = require('mongoose');

const hackathonSchema = new mongoose.Schema(
  {
    memberId: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    registerNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    mailId: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    hackathonName: {
      type: String,
      required: [true, 'Hackathon name is required'],
      trim: true,
    },
    hackathonVenue: {
      type: String,
      required: [true, 'Hackathon venue is required'],
      trim: true,
    },
    hackathonDate: {
      type: String,
      required: [true, 'Hackathon date is required'],
      trim: true,
    },
    certificateName: {
      type: String,
      required: true,
      trim: true,
    },
    certificateType: {
      type: String,
      required: true,
      trim: true,
    },
    certificateData: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

hackathonSchema.index({ memberId: 1, createdAt: -1 });
hackathonSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Hackathon', hackathonSchema);
