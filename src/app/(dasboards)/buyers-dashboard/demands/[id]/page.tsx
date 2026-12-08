"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Package, CheckCircle, Clock, FileText } from "lucide-react";
import { toast } from "sonner";
import { buyerService, type BackendDemand, type BuyerOrderTrackingEvent } from "~/lib/services/buyer.service";
import { FADE_IN_VARIANT, STAGGER_CONTAINER_VARIANT, isWeighedFishVariant, WEIGHT_VARIANCE_NOTICE } from "~/types/constants";
import { LoadingState } from "~/components/ui/LoadingState";
import { EmptyState } from "~/components/ui/EmptyState";
import { PaymentStatusBadge, getPayButtonState } from "~/components/ui/PaymentStatusBadge";
import { formatStatus, statusColorClass } from "~/types/constants";

const FULFILLMENT_STAGE_LABELS: Record<string, string> = {
  awaiting_farmer_dispatch: "Awaiting acceptance",
  at_cluster_office: "Cluster farmer is sourcing your order",
  ready_for_pickup: "Ready for pickup at the cluster office",
  escalated_to_rider: "Escalated to a delivery rider",
  out_for_delivery: "Out for delivery",
  delivered_awaiting_confirmation: "Delivered — please confirm receipt",
  completed: "Completed",
};

export default function DemandDetailPage() {
  const params = useParams();
  const router = useRouter();
  const demandId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [demand, setDemand] = useState<BackendDemand | null>(null);
  const [paymentAccount, setPaymentAccount] = useState<{
    accountNumber: string;
    accountName: string | null;
    bankName: string | null;
    reference: string;
  } | null>(null);
  const [tracking, setTracking] = useState<BuyerOrderTrackingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = async () => {
    if (!demandId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [demandRes, trackingRes] = await Promise.all([
        buyerService.getDemand(demandId),
        buyerService.getDemandTracking(demandId),
      ]);
      setDemand(demandRes.data.demand);
      setPaymentAccount(demandRes.data.paymentAccount);
      setTracking(trackingRes.data.tracking ?? []);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to load demand");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandId]);

  const handlePay = async () => {
    if (!demandId) return;
    setPaying(true);
    try {
      await buyerService.payDemandWithWallet(demandId);
      toast.success("Payment successful. Your demand is now live.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Payment failed");
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!demandId) return;
    setConfirming(true);
    try {
      await buyerService.confirmDemandReceipt(demandId);
      toast.success("Receipt confirmed. Thanks!");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to confirm receipt");
    } finally {
      setConfirming(false);
    }
  };

  if (loading) return <LoadingState message="Loading demand details..." size="lg" />;

  if (errorMessage || !demand) {
    return (
      <EmptyState
        icon={Package}
        title="Unable to load demand"
        description={errorMessage ?? "Demand not found."}
        actionLabel="Back to Demands"
        actionHref="/buyers-dashboard/demands"
        size="lg"
      />
    );
  }

  const canConfirmReceipt = ["ready_for_pickup", "delivered_awaiting_confirmation"].includes(
    demand.fulfillmentStage,
  );

  return (
    <div className="flex flex-col gap-(--section-gap)">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-col gap-2">
          <button
            onClick={() => router.push("/buyers-dashboard/demands")}
            className="group flex items-center gap-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900"
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
            Back to Demands
          </button>
          <h1 className="font-ubuntu text-3xl font-bold text-(--heading-colour) capitalize">
            {formatStatus(demand.fishVariant)} Demand
          </h1>
        </div>
        <span className={`rounded-full px-4 py-2 text-sm font-medium ${statusColorClass(demand.status)}`}>
          {formatStatus(demand.status)}
        </span>
      </motion.div>

      <motion.div
        variants={STAGGER_CONTAINER_VARIANT}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
      >
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Summary */}
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-(--heading-colour)">Order Summary</h2>
            <div className="flex flex-col gap-3">
              <div className="flex justify-between text-sm text-(--text-colour)">
                <span>{demand.quantityPieces ? "Quantity" : "Weight"}</span>
                <span>{demand.quantityPieces ? `${demand.quantityPieces} pieces` : `${demand.weightKg} kg`}</span>
              </div>
              <div className="flex justify-between text-sm text-(--text-colour)">
                <span>Price per {demand.quantityPieces ? "piece" : "kg"}</span>
                <span>₦{demand.pricePerUnit.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm text-(--text-colour)">
                <span>Subtotal</span>
                <span>₦{demand.totalAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm text-(--text-colour)">
                <span>Delivery Fee</span>
                <span>₦{demand.deliveryFee.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-3">
                <span className="font-ubuntu font-bold text-(--heading-colour)">Total</span>
                <span className="font-ubuntu text-xl font-bold text-(--theme-green-dark)">
                  ₦{demand.grandTotal.toLocaleString()}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Tracking timeline — driven by real DemandTracking events */}
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-(--heading-colour)">Tracking History</h2>
            {tracking.length === 0 ? (
              <p className="font-roboto-slab text-sm text-(--text-colour)">No tracking events yet.</p>
            ) : (
              <div className="relative ml-4 space-y-6 border-l-2 border-green-200 pb-2">
                {tracking.map((event, idx) => (
                  <div key={idx} className="relative">
                    <div className="absolute -left-[25px] flex h-10 w-10 items-center justify-center rounded-full border-4 border-white bg-green-100">
                      {idx === tracking.length - 1 ? (
                        <Clock size={16} className="text-green-600" />
                      ) : (
                        <CheckCircle size={16} className="text-green-600" />
                      )}
                    </div>
                    <div className="ml-8">
                      <p className="font-roboto-slab font-semibold text-(--heading-colour) capitalize">
                        {FULFILLMENT_STAGE_LABELS[event.status] ?? formatStatus(event.status)}
                      </p>
                      <p className="font-roboto-slab text-sm text-(--text-colour)">{event.message}</p>
                      <p className="font-roboto-slab text-xs text-gray-400">
                        {new Date(event.createdAt).toLocaleString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Delivery photos — the rider photographs the product at pickup and
              again at handoff (no OTP in this flow); comparing the two here is
              what replaces the old phone-verification step. */}
          {(demand.pickupPhotoUrl || demand.handoffPhotoUrl) && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 text-xl font-bold text-(--heading-colour)">Delivery Photos</h2>
              <p className="font-roboto-slab mb-4 text-sm text-(--text-colour)">
                Compare the product at pickup and at handoff before confirming.
              </p>
              {isWeighedFishVariant(demand.fishVariant) && (
                <p className="font-roboto-slab mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  {WEIGHT_VARIANCE_NOTICE}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-roboto-slab mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
                    At Pickup
                  </p>
                  {demand.pickupPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={demand.pickupPhotoUrl}
                      alt="Product at pickup"
                      className="aspect-square w-full rounded-xl border border-(--border-gray) object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-dashed border-gray-300 text-xs text-gray-400">
                      Not photographed yet
                    </div>
                  )}
                </div>
                <div>
                  <p className="font-roboto-slab mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
                    At Handoff
                  </p>
                  {demand.handoffPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={demand.handoffPhotoUrl}
                      alt="Product at handoff"
                      className="aspect-square w-full rounded-xl border border-(--border-gray) object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-dashed border-gray-300 text-xs text-gray-400">
                      Not delivered yet
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* Confirm receipt */}
          {canConfirmReceipt && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 text-xl font-bold text-(--heading-colour)">Confirm Receipt</h2>
              <p className="font-roboto-slab mb-4 text-sm text-(--text-colour)">
                {demand.fulfillmentMethod === "pickup"
                  ? "Confirm you've picked up your order from the cluster farmer's office."
                  : "Confirm the rider delivered your order."}
              </p>
              <button
                onClick={handleConfirmReceipt}
                disabled={confirming}
                className="flex h-12 w-full items-center justify-center rounded-full bg-(--theme-green-dark) text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {confirming ? "Confirming..." : "Confirm Receipt"}
              </button>
            </motion.div>
          )}
        </div>

        {/* Sidebar */}
        <div className="flex flex-col gap-6">
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-(--heading-colour)">Fulfillment</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Method</p>
                <p className="font-roboto-slab font-medium text-(--heading-colour) capitalize">
                  {demand.fulfillmentMethod}
                </p>
              </div>
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Current Stage</p>
                <p className="font-roboto-slab font-medium text-(--heading-colour)">
                  {FULFILLMENT_STAGE_LABELS[demand.fulfillmentStage] ?? demand.fulfillmentStage}
                </p>
              </div>
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">
                  {demand.fulfillmentMethod === "pickup" ? "Your Address" : "Delivery Address"}
                </p>
                <p className="font-roboto-slab leading-relaxed font-medium text-(--heading-colour)">
                  {demand.deliveryAddress}
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-(--heading-colour)">Payment</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Status</p>
                <PaymentStatusBadge
                  paymentStatus={demand.paymentStatus}
                  walletPaymentStatus={demand.walletPaymentStatus}
                />
              </div>
              {demand.paymentStatus !== "paid" && paymentAccount && (
                <div className="rounded-2xl border border-(--border-gray) p-4">
                  <p className="text-xs text-(--text-colour)">Transfer to</p>
                  <p className="font-ubuntu text-xl font-bold text-(--heading-colour)">
                    {paymentAccount.accountNumber}
                  </p>
                  <p className="text-sm text-(--text-colour)">
                    {paymentAccount.accountName} {paymentAccount.bankName ? `• ${paymentAccount.bankName}` : ""}
                  </p>
                  <p className="mt-2 text-xs text-(--text-colour)">
                    Reference (include this in the transfer narration)
                  </p>
                  <p className="font-ubuntu text-base font-bold text-(--heading-colour)">
                    {paymentAccount.reference}
                  </p>
                  <p className="mt-2 text-xs text-(--text-colour)">
                    Transfer ₦{demand.grandTotal.toLocaleString()} — your demand goes live automatically once it's confirmed.
                  </p>
                  <button
                    onClick={load}
                    className="mt-3 flex h-10 w-full items-center justify-center rounded-full border border-(--border-gray) text-xs font-semibold text-(--text-colour) transition hover:bg-(--gray-bg)"
                  >
                    I&apos;ve paid — check status
                  </button>
                </div>
              )}
              {demand.status === "pending" &&
                getPayButtonState(demand.paymentStatus, demand.walletPaymentStatus).show && (
                  <button
                    onClick={handlePay}
                    disabled={paying}
                    className="flex h-10 w-full items-center justify-center rounded-full border border-(--border-gray) text-xs font-medium text-(--text-colour) transition hover:bg-(--gray-bg) disabled:opacity-50"
                  >
                    {paying
                      ? "Paying..."
                      : `Or pay ₦${demand.grandTotal.toLocaleString()} from wallet balance`}
                  </button>
                )}
            </div>
          </motion.div>

          {demand.notes && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-(--border-gray) bg-(--white) p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 flex items-center gap-2 text-xl font-bold text-(--heading-colour)">
                <FileText size={18} /> Notes
              </h2>
              <p className="font-roboto-slab text-sm text-(--text-colour)">{demand.notes}</p>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
