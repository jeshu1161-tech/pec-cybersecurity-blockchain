const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    passId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
    },
    year: {
      type: String,
      required: [true, 'Year of study is required'],
      enum: ['1st Year', '2nd Year', '3rd Year', '4th Year'],
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
    },
    registerNumber: {
      type: String,
      required: [true, 'Register number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    mailId: {
      type: String,
      required: [true, 'Mail ID is required'],
      lowercase: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

studentSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Student', studentSchema);
