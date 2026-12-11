"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Package, Clock, CheckCircle, FileText } from "lucide-react";
import { toast } from "sonner";
import { FADE_IN_VARIANT, STAGGER_CONTAINER_VARIANT, formatStatus, isWeighedFishVariant, WEIGHT_VARIANCE_NOTICE } from "~/types/constants";
import { LoadingState } from "~/components/ui/LoadingState";
import { EmptyState } from "~/components/ui/EmptyState";
import { PaymentStatusBadge } from "~/components/ui/PaymentStatusBadge";
import { buyerService, type BuyerOrderDetail, type BuyerOrderTrackingEvent } from "~/lib/services/buyer.service";

const FULFILLMENT_STAGE_LABELS: Record<string, string> = {
  awaiting_farmer_dispatch: "Awaiting farmer dispatch",
  dispatched_to_cluster: "On the way to the cluster office",
  at_cluster_office: "At the cluster office",
  ready_for_pickup: "Ready for pickup at the cluster office",
  escalated_to_rider: "Escalated to a delivery rider",
  out_for_delivery: "Out for delivery",
  delivered_awaiting_confirmation: "Delivered — please confirm receipt",
  completed: "Completed",
};

const PAYOUT_OPTIONS = ["30 seconds", "5 minutes", "30 minutes", "1 hour", "6 hours", "12 hours", "24 hours"];

export default function OrderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [order, setOrder] = useState<BuyerOrderDetail | null>(null);
  const [tracking, setTracking] = useState<BuyerOrderTrackingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentAccount, setPaymentAccount] = useState<{
    accountNumber: string;
    accountName: string | null;
    bankName: string | null;
    reference: string;
  } | null>(null);
  const [selectedPayoutWindow, setSelectedPayoutWindow] = useState("24 hours");
  const [confirming, setConfirming] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const load = async () => {
    if (!orderId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [orderRes, trackingRes] = await Promise.all([
        buyerService.getOrder(orderId),
        buyerService.getOrderTracking(orderId),
      ]);
      setOrder(orderRes.data.order);
      setPaymentAccount(orderRes.data.paymentAccount);
      setTracking(trackingRes.data.tracking ?? []);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to load order");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const handleCheckPayment = async () => {
    if (!orderId) return;
    setCheckingPayment(true);
    try {
      const res = await buyerService.checkOrderPayment(orderId);
      if (res.data.paymentStatus === "paid") {
        toast.success("Payment confirmed!");
      } else {
        toast.info("Still waiting for the transfer to arrive — try again in a moment.");
      }
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't check payment status");
    } finally {
      setCheckingPayment(false);
    }
  };

  const handlePrintInvoice = () => {
    if (!order) return;
    const rowsHtml = order.items
      .map(
        (item) => `
          <tr>
            <td>${item.fishType ?? order.listingFishType ?? "Item"}${item.variant ? ` • ${item.variant}` : ""}</td>
            <td>${item.weightKg}${item.unit === "piece" ? " piece" : "kg"} × ${item.quantity}</td>
            <td>₦${item.pricePerUnit.toLocaleString()}</td>
            <td>₦${item.totalPrice.toLocaleString()}</td>
          </tr>`,
      )
      .join("");

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Invoice ${order.orderNumber}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #111; padding: 32px; }
            h1 { font-size: 20px; margin-bottom: 4px; }
            table { width: 100%; border-collapse: collapse; margin-top: 24px; }
            th, td { text-align: left; padding: 8px; border-bottom: 1px solid #e5e7eb; font-size: 13px; }
            .totals { margin-top: 16px; width: 100%; max-width: 280px; margin-left: auto; }
            .totals div { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
            .grand { font-weight: bold; font-size: 15px; border-top: 1px solid #111; padding-top: 8px; margin-top: 4px; }
          </style>
        </head>
        <body>
          <h1>AgroChain Invoice</h1>
          <p>Order ${order.orderNumber} — ${formatStatus(order.status)}</p>
          <table>
            <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div class="totals">
            <div><span>Subtotal</span><span>₦${order.totalAmount.toLocaleString()}</span></div>
            <div><span>Delivery Fee</span><span>${order.deliveryFee ? `₦${order.deliveryFee.toLocaleString()}` : "None (pickup)"}</span></div>
            <div class="grand"><span>Total</span><span>₦${order.grandTotal.toLocaleString()}</span></div>
          </div>
        </body>
      </html>`;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to print your invoice.");
      return;
    }
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const handleConfirmDelivery = async () => {
    if (!order || !orderId) return;
    setConfirming(true);
    try {
      await buyerService.confirmDelivery(orderId, selectedPayoutWindow);
      toast.success(
        order.fulfillmentMethod === "pickup"
          ? "Pickup confirmed. Payout countdown started."
          : "Delivery confirmed. Payout countdown started.",
      );
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to confirm");
    } finally {
      setConfirming(false);
    }
  };

  if (loading) return <LoadingState message="Loading order details..." size="lg" />;

  if (errorMessage || !order) {
    return (
      <EmptyState
        icon={Package}
        title="Unable to load order"
        description={errorMessage ?? "We couldn't find the order you're looking for."}
        actionLabel="Back to Orders"
        actionHref="/buyers-dashboard/orders"
        size="lg"
      />
    );
  }

  const canConfirm = ["ready_for_pickup", "delivered_awaiting_confirmation"].includes(order.fulfillmentStage);

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-col gap-2">
          <button
            onClick={() => router.push("/buyers-dashboard/orders")}
            className="group flex items-center gap-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900"
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
            Back to Orders
          </button>
          <h1 className="font-ubuntu text-3xl font-bold text-gray-900">Order {order.orderNumber}</h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full bg-blue-100 px-4 py-2 text-sm font-medium text-blue-700 capitalize">
            {formatStatus(order.status)}
          </span>
          <button
            onClick={handlePrintInvoice}
            className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <FileText size={16} />
            Invoice
          </button>
        </div>
      </motion.div>

      <motion.div
        variants={STAGGER_CONTAINER_VARIANT}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
      >
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Order Items */}
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-gray-900">Items Ordered</h2>
            <div className="flex flex-col gap-4">
              {order.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col rounded-xl border border-gray-100 bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-green-100 text-green-600">
                      <Package size={24} />
                    </div>
                    <div>
                      <p className="font-roboto-slab font-semibold text-gray-900">
                        {item.fishType ?? order.listingFishType}
                        {item.variant ? ` • ${item.variant}` : ""}
                      </p>
                      <p className="font-roboto-slab text-sm text-gray-500">
                        {item.weightKg}
                        {item.unit === "piece" ? " piece" : "kg"} × {item.quantity}{" "}
                        {item.processed ? "• Processed" : "• Unprocessed"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 text-left sm:mt-0 sm:text-right">
                    <p className="font-roboto-slab font-bold text-gray-900">
                      ₦{item.totalPrice.toLocaleString()}
                    </p>
                    <p className="font-roboto-slab text-xs text-gray-500">
                      ₦{item.pricePerUnit.toLocaleString()} per pack
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-6">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Subtotal</span>
                <span>₦{order.totalAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm text-gray-600">
                <span>Delivery Fee</span>
                <span>{order.deliveryFee ? `₦${order.deliveryFee.toLocaleString()}` : "None (pickup)"}</span>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-3">
                <span className="font-ubuntu font-bold text-gray-900">Total</span>
                <span className="font-ubuntu text-xl font-bold text-green-600">
                  ₦{order.grandTotal.toLocaleString()}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Tracking timeline — driven by real OrderTracking events */}
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-gray-900">Order Tracking</h2>
            {tracking.length === 0 ? (
              <p className="font-roboto-slab text-sm text-gray-500">No tracking events yet.</p>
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
                      <p className="font-roboto-slab font-semibold text-gray-900 capitalize">
                        {FULFILLMENT_STAGE_LABELS[event.status] ?? formatStatus(event.status)}
                      </p>
                      <p className="font-roboto-slab text-sm text-gray-500">{event.message}</p>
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
          {(order.pickupPhotoUrl || order.handoffPhotoUrl) && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 text-xl font-bold text-gray-900">Delivery Photos</h2>
              <p className="font-roboto-slab mb-4 text-sm text-gray-500">
                Compare the product at pickup and at handoff before confirming.
              </p>
              {isWeighedFishVariant(order.fishVariant) && (
                <p className="font-roboto-slab mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  {WEIGHT_VARIANCE_NOTICE}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-roboto-slab mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
                    At Pickup
                  </p>
                  {order.pickupPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={order.pickupPhotoUrl}
                      alt="Product at pickup"
                      className="aspect-square w-full rounded-xl border border-gray-200 object-cover"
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
                  {order.handoffPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={order.handoffPhotoUrl}
                      alt="Product at handoff"
                      className="aspect-square w-full rounded-xl border border-gray-200 object-cover"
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

          {/* Confirm delivery/pickup */}
          {canConfirm && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 text-xl font-bold text-gray-900">
                Confirm {order.fulfillmentMethod === "pickup" ? "Pickup" : "Delivery"}
              </h2>
              <p className="font-roboto-slab mb-4 text-sm text-gray-500">
                {order.fulfillmentMethod === "pickup"
                  ? "Confirm you've picked up your order from the cluster office to start the payout countdown."
                  : "Confirm you received your delivery in good condition to start the payout countdown."}
              </p>

              <p className="mb-3 text-sm text-gray-600">Select payout countdown window:</p>
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PAYOUT_OPTIONS.map((option) => (
                  <button
                    key={option}
                    onClick={() => setSelectedPayoutWindow(option)}
                    className={`rounded-full px-3 py-2 text-sm font-medium transition ${
                      selectedPayoutWindow === option
                        ? "bg-green-600 text-white"
                        : "border border-gray-200 text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>

              <button
                onClick={handleConfirmDelivery}
                disabled={confirming}
                className="flex h-12 w-full items-center justify-center rounded-full bg-green-600 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {confirming ? "Confirming..." : `Confirm ${order.fulfillmentMethod === "pickup" ? "Pickup" : "Delivery"}`}
              </button>
            </motion.div>
          )}
        </div>

        {/* Sidebar Info */}
        <div className="flex flex-col gap-6">
          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-gray-900">Order Details</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Order Number</p>
                <p className="font-roboto-slab font-medium text-gray-900">{order.orderNumber}</p>
              </div>
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Date Placed</p>
                <p className="font-roboto-slab font-medium text-gray-900">
                  {new Date(order.createdAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Supplier</p>
                <p className="font-roboto-slab font-medium text-gray-900">{order.clusterFarmerName}</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-gray-900">Fulfillment</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Method</p>
                <p className="font-roboto-slab font-medium text-gray-900 capitalize">
                  {order.fulfillmentMethod}
                </p>
              </div>
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Current Stage</p>
                <p className="font-roboto-slab font-medium text-gray-900">
                  {FULFILLMENT_STAGE_LABELS[order.fulfillmentStage] ?? order.fulfillmentStage}
                </p>
              </div>
              {order.fulfillmentMethod === "pickup" ? (
                <div>
                  <p className="font-roboto-slab mb-1 text-sm text-gray-500">Pickup Location</p>
                  <p className="font-roboto-slab leading-relaxed font-medium text-gray-900">
                    {order.warehouseLocation ?? "Cluster office address will be shared once assigned."}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="font-roboto-slab mb-1 text-sm text-gray-500">Delivery Address</p>
                  <p className="font-roboto-slab leading-relaxed font-medium text-gray-900">
                    {order.deliveryAddress}
                  </p>
                </div>
              )}
            </div>
          </motion.div>

          <motion.div
            variants={FADE_IN_VARIANT}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-ubuntu mb-4 text-xl font-bold text-gray-900">Payment</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-roboto-slab mb-1 text-sm text-gray-500">Payment Status</p>
                <PaymentStatusBadge
                  paymentStatus={order.paymentStatus}
                  walletPaymentStatus={order.walletPaymentStatus}
                />
              </div>
              {order.paymentStatus !== "paid" && paymentAccount && (
                <div className="rounded-2xl border border-gray-200 p-4">
                  <p className="text-xs text-gray-500">Transfer to</p>
                  <p className="font-ubuntu text-xl font-bold text-gray-900">{paymentAccount.accountNumber}</p>
                  <p className="text-sm text-gray-600">
                    {paymentAccount.accountName} {paymentAccount.bankName ? `• ${paymentAccount.bankName}` : ""}
                  </p>
                  <p className="mt-2 text-xs text-gray-500">Reference (include this in the transfer narration)</p>
                  <p className="font-ubuntu text-base font-bold text-gray-900">{paymentAccount.reference}</p>
                  <p className="mt-2 text-xs text-gray-500">
                    Transfer ₦{order.grandTotal.toLocaleString()} — your order is confirmed automatically once it's received.
                  </p>
                  <button
                    onClick={handleCheckPayment}
                    disabled={checkingPayment}
                    className="mt-3 flex h-10 w-full items-center justify-center rounded-full border border-gray-200 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    {checkingPayment ? "Checking..." : "I've paid — check status"}
                  </button>
                </div>
              )}
            </div>
          </motion.div>

          {order.notes && (
            <motion.div
              variants={FADE_IN_VARIANT}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <h2 className="font-ubuntu mb-2 flex items-center gap-2 text-xl font-bold text-gray-900">
                <FileText size={18} /> Notes
              </h2>
              <p className="font-roboto-slab text-sm text-gray-500">{order.notes}</p>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
