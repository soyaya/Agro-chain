"use client";

import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, Lock } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "~/lib/api";
import { walletService, type Bank } from "~/lib/services/wallet.service";
import { payoutAccountService, type PayoutBankAccount } from "~/lib/services/payoutAccount.service";
import { DynamicInput, SelectInput } from "~/components/dynamic-input";

/**
 * Replaces the old wallet/BVN flow for anyone who gets PAID OUT by the
 * platform (farmer, cluster farmer, rider, supply admin) — no wallet, no
 * BVN, just the real bank/Opay/Palmpay account their own money lands in.
 * Resolved and name-matched server-side (see payout-account.controller.ts)
 * and locked after the first save — self-service changes are deliberately
 * not allowed, since that's exactly what account-redirect fraud relies on.
 */
export function PayoutAccountPanel() {
  const [account, setAccount] = useState<PayoutBankAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    payoutAccountService
      .getPayoutAccount()
      .then((res) => {
        if (mounted) setAccount(res.data.payoutAccount);
      })
      .catch(() => {
        // Treat a lookup failure the same as "not set yet" — the form below
        // is harmless to show either way, and retrying the save will surface
        // any real error.
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (account) return;
    walletService
      .getBanks()
      .then((res) => setBanks(res.data.banks))
      .catch(() => {
        toast.error("Couldn't load the bank list — refresh to try again.");
      });
  }, [account]);

  const handleSave = async () => {
    const bank = banks.find((b) => b.bankCode === bankCode);
    if (!bank || !accountNumber.trim()) {
      toast.error("Choose a bank and enter your account number.");
      return;
    }
    setSaving(true);
    try {
      const res = await payoutAccountService.setPayoutAccount({
        bankCode: bank.bankCode,
        bankName: bank.bankName,
        accountNumber: accountNumber.trim(),
      });
      setAccount(res.data.payoutAccount);
      toast.success("Payout account saved.");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Couldn't save that account.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-(--border-gray) bg-(--white) p-(--space-xl)">
        <Loader2 size={20} className="animate-spin text-(--text-colour)" />
      </div>
    );
  }

  if (account) {
    return (
      <div className="rounded-3xl border border-(--border-gray) bg-(--white) p-(--space-xl) shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck size={20} className="text-(--theme-green-dark)" />
          <h2 className="font-ubuntu text-lg font-bold text-(--heading-colour)">Payout Account</h2>
        </div>
        <div className="mt-4 rounded-2xl bg-(--gray-bg) p-4">
          <p className="font-ubuntu text-xl font-bold text-(--heading-colour)">{account.account_number}</p>
          <p className="text-sm text-(--text-colour)">
            {account.account_name} • {account.bank_name}
          </p>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-(--text-colour)">
          <Lock size={12} />
          Locked — this is where your payouts are sent. Contact support to change it.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-(--border-gray) bg-(--white) p-(--space-xl) shadow-sm">
      <h2 className="font-ubuntu text-lg font-bold text-(--heading-colour)">Set Up Your Payout Account</h2>
      <p className="mt-1 text-sm text-(--text-colour)">
        Add the real bank, Opay, or Palmpay account your payouts should land in. We'll verify it
        belongs to you before saving — this can only be set once.
      </p>
      <div className="mt-4 flex flex-col gap-4">
        <SelectInput
          label="Bank"
          searchable
          searchPlaceholder="Search banks..."
          options={banks.map((b) => ({ value: b.bankCode, label: b.bankName }))}
          value={bankCode}
          onValueChange={setBankCode}
        />
        <DynamicInput
          label="Account Number"
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          placeholder="10-digit account number"
        />
        <button
          onClick={handleSave}
          disabled={saving || !bankCode || !accountNumber.trim()}
          className="flex h-12 w-full items-center justify-center rounded-full bg-(--theme-green-dark) text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Verifying..." : "Verify & Save"}
        </button>
      </div>
    </div>
  );
}
