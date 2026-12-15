import mongoose from 'mongoose';

const bankAccountSchema = new mongoose.Schema(
  {
    bankName: {
      type: String,
      required: [true, 'Bank name is required'],
      trim: true
    },
    accountNumber: {
      type: String,
      required: [true, 'Account number is required'],
      trim: true
    },
    accountHolder: {
      type: String,
      trim: true,
      default: 'Wellmora Enterprise'
    },
    accountType: {
      type: String,
      enum: ['Current', 'Savings', 'Overdraft', 'UPI Wallet'],
      default: 'Current'
    },
    openingBalance: {
      type: Number,
      default: 0
    },
    isDefault: {
      type: Boolean,
      default: false
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

bankAccountSchema.index({ bankName: 1, accountNumber: 1 }, { unique: true });

const BankAccount = mongoose.model('BankAccount', bankAccountSchema);

export default BankAccount;
