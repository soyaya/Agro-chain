import { apiFetch } from "~/lib/api";

export interface PayoutBankAccount {
  id: string;
  bank_code: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  locked_at: string;
}

export const payoutAccountService = {
  /** Get the current user's own payout bank account, or null if not set yet. */
  getPayoutAccount() {
    return apiFetch<{ status: string; data: { payoutAccount: PayoutBankAccount | null } }>(
      "/payout-account",
    );
  },

  /** Register the current user's payout bank account — one-time, locked after the first save. */
  setPayoutAccount(payload: { bankCode: string; bankName: string; accountNumber: string }) {
    return apiFetch<{ status: string; message: string; data: { payoutAccount: PayoutBankAccount } }>(
      "/payout-account",
      { method: "POST", body: JSON.stringify(payload) },
    );
  },
};
