import { randomBytes } from "node:crypto";
import { getClientUrl } from "../../config/clientUrl.js";
import { getStripe } from "../../config/stripe.js";
import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import {
  getListingFromDB,
  getPublicListingFromDB,
  relistListingInDB,
  releaseListingInDB,
  reserveListingInDB,
  sellListingInDB,
} from "../listing/model.js";
import { getOrderFromDB, updateOrderInDB } from "../order/model.js";
import {
  ensurePaymentInDB,
  getPaymentFromDB,
  startPaymentAttemptInDB,
  updatePaymentInDB,
} from "./model.js";

const CURRENCY = "bdt";
// Stripe needs at least 30 minutes; the extra minute allows for clock drift.
const CHECKOUT_MINUTES = 31;

// Stripe counts in the smallest unit: 1 taka = 100 poisha.
const toStripeAmount = (taka) => taka * 100;

const canBePaid = (order) =>
  order.status === "pending" && ["unpaid", "failed"].includes(order.paymentStatus);

async function callStripe(action) {
  try {
    return await action(getStripe());
  } catch (error) {
    console.error("Stripe request failed:", error.type || error.name, error.message);
    throw new AppError(502, "The payment service is not responding. Please try again.");
  }
}

function getSession(sessionId) {
  return callStripe((stripe) => stripe.checkout.sessions.retrieve(sessionId));
}

function createSession({ order, listing, buyer, payment, expiresAt }) {
  const orderId = String(order._id);
  const clientUrl = getClientUrl();

  return callStripe((stripe) =>
    stripe.checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],
        customer_email: buyer.email,
        client_reference_id: orderId,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: CURRENCY,
              unit_amount: toStripeAmount(payment.amount),
              product_data: {
                name: listing.title,
                images: listing.images.slice(0, 1),
              },
            },
          },
        ],
        metadata: {
          orderId,
          listingId: String(listing._id),
          userId: String(buyer._id),
          buyerId: String(buyer._id),
          sellerId: String(order.sellerId),
          buyerEmail: buyer.email,
          title: listing.title,
          amount: String(payment.amount),
          currency: CURRENCY,
        },
        expires_at: Math.floor(expiresAt.getTime() / 1000),
        success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/payment/cancel?order_id=${orderId}`,
      },
      { idempotencyKey: `checkout-${payment._id}-${payment.attempt}` }
    )
  );
}

// Opens a Stripe page for an unpaid order, or returns the one already open.
export async function openCheckout(orderId, buyer) {
  const order = await getOrderFromDB({ _id: orderId, buyerId: buyer._id });
  if (!order) throw new AppError(404, "Order not found");
  if (!canBePaid(order)) throw new AppError(409, "This order can no longer be paid for");

  const listing = await getPublicListingFromDB(order.listingId);
  if (!listing) throw new AppError(409, "This item is no longer available");

  let payment = await getPaymentFromDB({ orderId: order._id });
  // Claimed below. If another request takes this attempt first, this one stops.
  const attempt = payment?.attempt ?? 0;

  if (payment?.sessionId) {
    const session = await getSession(payment.sessionId);
    if (session.status === "complete") {
      await settlePayment(payment, session);
      throw new AppError(409, "This order has already been paid for");
    }
    if (session.status === "open") {
      if (payment.amount === listing.price) return session.url;
      await expireSession(payment.sessionId);
    }
  }

  const expiresAt = new Date(Date.now() + CHECKOUT_MINUTES * 60 * 1000);
  if (!(await reserveListing(listing._id, order._id, expiresAt))) {
    throw new AppError(
      409,
      "Another buyer is paying for this item right now. Please try again in 30 minutes."
    );
  }

  const { _id } = await ensurePaymentInDB(order._id, {
    buyerId: order.buyerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    title: listing.title,
    transactionId: `BD-${randomBytes(8).toString("hex").toUpperCase()}`,
    amount: listing.price,
    currency: CURRENCY,
    method: "card",
    gatewayResponse: null,
  });
  payment = await startPaymentAttemptInDB({ _id, attempt }, {
    amount: listing.price,
    title: listing.title,
    sessionId: null,
  });
  if (!payment) throw new AppError(409, "Your payment page is already opening");

  let session;
  try {
    session = await createSession({ order, listing, buyer, payment, expiresAt });
  } catch (error) {
    await releaseListingInDB(listing._id, order._id);
    throw error;
  }

  await updatePaymentInDB({ _id: payment._id }, { sessionId: session.id });
  const ready = await updateOrderInDB(
    { _id: order._id, status: "pending" },
    { amount: payment.amount, paymentStatus: "unpaid" }
  );
  if (!ready) {
    // The order was cancelled in another tab while Stripe was answering.
    await expireSession(session.id);
    await releaseListingInDB(listing._id, order._id);
    throw new AppError(409, "This order can no longer be paid for");
  }
  return session.url;
}

// There are no webhooks, so a buyer who paid but never came back to the site
// is only found by asking Stripe. That is done before giving the item away.
async function reserveListing(listingId, orderId, expiresAt) {
  const listing = await getListingFromDB({ _id: listingId });
  if (listing?.reservedOrderId && !listing.reservedOrderId.equals(orderId)) {
    const payment = await getPaymentFromDB({ orderId: listing.reservedOrderId });
    if (payment) await refreshPayment(payment);
  }
  return reserveListingInDB(listingId, orderId, expiresAt);
}

function expireSession(sessionId) {
  return callStripe((stripe) => stripe.checkout.sessions.expire(sessionId));
}

// Called before an unpaid order is cancelled.
export async function closeCheckout(order) {
  const payment = await getPaymentFromDB({ orderId: order._id });
  if (payment?.sessionId && payment.status === "pending") {
    const session = await getSession(payment.sessionId);
    if (session.status === "complete") {
      await settlePayment(payment, session);
      throw new AppError(409, "This order has already been paid for");
    }
    if (session.status === "open") await expireSession(payment.sessionId);
  }
  if (payment) {
    await updatePaymentInDB({ _id: payment._id, status: "pending" }, { status: "failed" });
  }
  await releaseListingInDB(order.listingId, order._id);
}

function sessionMatchesPayment(session, payment) {
  return (
    session.payment_status === "paid" &&
    session.id === payment.sessionId &&
    session.client_reference_id === String(payment.orderId) &&
    session.metadata?.orderId === String(payment.orderId) &&
    session.metadata?.userId === String(payment.buyerId) &&
    session.amount_total === toStripeAmount(payment.amount) &&
    session.currency === payment.currency
  );
}

/**
 * Records a completed Stripe session. Every step is conditional and can be
 * repeated, so refreshing the success page never pays or notifies twice.
 * Payment is updated last: if the server stops half way, the next call resumes.
 */
async function settlePayment(payment, session) {
  if (payment.status === "paid" || payment.status === "refunded") return;
  if (!sessionMatchesPayment(session, payment)) {
    console.error("Stripe session does not match payment", String(payment._id));
    throw new AppError(400, "This payment does not match your order");
  }

  const gatewayResponse = {
    sessionId: session.id,
    paymentIntentId:
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id,
    status: session.status,
    paymentStatus: session.payment_status,
    amountTotal: session.amount_total,
    currency: session.currency,
  };

  const order = await getOrderFromDB({ _id: payment.orderId });
  const sold =
    order.status !== "cancelled" &&
    order.status !== "refunded" &&
    (await sellListingInDB(order.listingId, order._id));
  if (!sold) {
    await refundUnavailableItem(payment, gatewayResponse);
    return;
  }

  const paidAt = new Date();
  await updateOrderInDB(
    { _id: order._id, status: "pending" },
    { status: "confirmed", paymentStatus: "paid", amount: payment.amount, paidAt }
  );
  const settled = await updatePaymentInDB(
    { _id: payment._id, status: { $in: ["pending", "failed"] } },
    { status: "paid", gatewayResponse, paidAt }
  );
  if (!settled) return;

  await Promise.all([
    notify(order.buyerId, {
      title: "Payment successful",
      message: `Your order for "${order.listing.title}" is confirmed.`,
      link: `/dashboard/user/orders/${order._id}`,
    }),
    notify(order.sellerId, {
      title: "New order",
      message: `"${order.listing.title}" was sold. Please ship it soon.`,
      link: "/dashboard/seller/sales",
    }),
  ]);
}

async function sendRefund(payment, paymentIntentId) {
  const refund = await callStripe(async (stripe) => {
    try {
      return await stripe.refunds.create(
        { payment_intent: paymentIntentId },
        { idempotencyKey: `refund-${payment._id}` }
      );
    } catch (error) {
      if (error.code === "charge_already_refunded") return { id: null };
      throw error;
    }
  });
  if (refund.status === "failed" || refund.status === "canceled") {
    throw new AppError(502, "Stripe could not complete the refund. Please try again.");
  }
  return refund.id;
}

// Two buyers can only both pay if one took longer than the reservation.
async function refundUnavailableItem(payment, gatewayResponse) {
  const refundId = await sendRefund(payment, gatewayResponse.paymentIntentId);
  const order = await updateOrderInDB(
    { _id: payment.orderId, paymentStatus: { $ne: "refunded" } },
    { status: "refunded", paymentStatus: "refunded" }
  );
  await updatePaymentInDB(
    { _id: payment._id, status: { $ne: "refunded" } },
    { status: "refunded", gatewayResponse: { ...gatewayResponse, refundId } }
  );
  if (order) {
    await notify(order.buyerId, {
      title: "Payment refunded",
      message: `"${order.listing.title}" was no longer available, so your payment was refunded.`,
      link: `/dashboard/user/orders/${order._id}`,
    });
  }
}

// Asks Stripe for the current state of a pending payment and records it.
export async function refreshPayment(payment) {
  if (payment.status !== "pending" || !payment.sessionId) return;

  const session = await getSession(payment.sessionId);
  if (session.status === "complete") {
    await settlePayment(payment, session);
  } else if (session.status === "expired") {
    const failed = await updatePaymentInDB(
      { _id: payment._id, status: "pending", sessionId: payment.sessionId },
      { status: "failed" }
    );
    if (failed) {
      await updateOrderInDB(
        { _id: payment.orderId, status: "pending", paymentStatus: "unpaid" },
        { paymentStatus: "failed" }
      );
      await releaseListingInDB(payment.listingId, payment.orderId);
    }
  }
}

export async function refundOrder(order, note) {
  const payment = await getPaymentFromDB({
    orderId: order._id,
    status: { $in: ["paid", "refunded"] },
  });
  if (!payment || order.paymentStatus !== "paid") {
    throw new AppError(409, "Only a paid order can be refunded");
  }

  const refundId = await sendRefund(payment, payment.gatewayResponse.paymentIntentId);
  await updatePaymentInDB(
    { _id: payment._id, status: "paid" },
    { status: "refunded", "gatewayResponse.refundId": refundId }
  );
  const refunded = await updateOrderInDB(
    { _id: order._id, paymentStatus: "paid" },
    {
      status: "refunded",
      paymentStatus: "refunded",
      refundRequest: {
        ...order.refundRequest,
        status: "approved",
        note: note || null,
        resolvedAt: new Date(),
      },
    }
  );
  if (!refunded) throw new AppError(409, "This order has already been refunded");

  // An item that never left the seller can be sold again.
  if (order.status === "confirmed") await relistListingInDB(order.listingId, order._id);
  return refunded;
}
