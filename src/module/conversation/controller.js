import { AppError } from "../../utils/AppError.js";
import { getPagination, paginationMeta } from "../../utils/query.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { getPublicListingFromDB } from "../listing/model.js";
import {
  markNotificationsReadInDB,
  replaceNotificationInDB,
} from "../notification/model.js";
import {
  addMessageInDB,
  findConversationsInDB,
  findMessagesInDB,
  getConversationFromDB,
  markConversationReadInDB,
  openConversationInDB,
} from "./model.js";

const TEXT_RULE = { type: "string", label: "Message", min: 1, max: 1000 };

const OTHER_SIDE = { buyer: "seller", seller: "buyer" };

function getSide(conversation, user) {
  return conversation.buyerId.equals(user._id) ? "buyer" : "seller";
}

// Buyers see the shop's name; sellers see the buyer's own name.
function getDisplayName(person, side) {
  return (side === "seller" && person?.businessName) || person?.name || "Deleted user";
}

function getLink({ _id }) {
  return `/dashboard/messages/${_id}`;
}

// The same conversation, described from the reader's side.
function toView(conversation, user) {
  const side = getSide(conversation, user);
  const otherSide = OTHER_SIDE[side];
  const other = conversation[otherSide];
  return {
    _id: conversation._id,
    side,
    listing: conversation.listing ?? null,
    person: {
      name: getDisplayName(other, otherSide),
      profileImage: other?.profileImage ?? null,
    },
    lastMessage: conversation.lastMessage && {
      text: conversation.lastMessage.text,
      isMine: conversation.lastMessage.senderId.equals(user._id),
    },
    lastMessageAt: conversation.lastMessageAt ?? null,
    unread: side === "buyer" ? conversation.unreadByBuyer : conversation.unreadBySeller,
  };
}

// Someone else's conversation is reported as "not found" so IDs reveal nothing.
async function getOwnConversation(req) {
  const conversation = await getConversationFromDB(
    toObjectId(req.params.id, "conversation ID"),
    req.user._id
  );
  if (!conversation) throw new AppError(404, "Conversation not found");
  return conversation;
}

async function sendMessage(conversation, user, text) {
  const side = getSide(conversation, user);
  const recipientSide = OTHER_SIDE[side];
  const recipient = conversation[recipientSide];

  if (side === "seller" && user.sellerStatus !== "approved") {
    throw new AppError(403, "Your seller account has not been approved");
  }
  if (!recipient || recipient.isBanned) {
    throw new AppError(403, "This person can no longer receive messages");
  }

  const message = await addMessageInDB({
    conversationId: conversation._id,
    senderId: user._id,
    text,
    recipientSide,
  });

  // One notification per conversation, renewed by each message, so a long chat
  // never fills the list. The message is already sent if this fails.
  try {
    await replaceNotificationInDB(recipient._id, getLink(conversation), {
      title: "New message",
      message: `${getDisplayName(user, side)} wrote to you about "${conversation.listing?.title ?? "an item"}".`,
    });
  } catch (error) {
    console.error("Could not create notification:", error.message);
  }
  return message;
}

export async function getConversations(req, res) {
  const pagination = getPagination(req.query, { defaultLimit: 20 });
  const { conversations, total, unread } = await findConversationsInDB(
    req.user._id,
    pagination
  );
  res.json({
    success: true,
    data: conversations.map((conversation) => toView(conversation, req.user)),
    meta: { ...paginationMeta(pagination, total), unread },
  });
}

// A buyer's first message about a listing. Writing again continues the same chat.
export async function startConversation(req, res) {
  const { listingId, text } = validateBody(req.body, {
    listingId: { type: "objectId", label: "Listing" },
    text: TEXT_RULE,
  });
  const listing = await getPublicListingFromDB(listingId);
  if (!listing) throw new AppError(404, "This listing is no longer available");
  if (listing.sellerId.equals(req.user._id)) {
    throw new AppError(400, "You cannot message yourself about your own listing");
  }

  const { _id } = await openConversationInDB({
    listingId,
    buyerId: req.user._id,
    sellerId: listing.sellerId,
  });
  const conversation = await getConversationFromDB(_id, req.user._id);
  await sendMessage(conversation, req.user, text);
  res.status(201).json({ success: true, message: "Message sent", data: { _id } });
}

export async function getConversation(req, res) {
  const conversation = await getOwnConversation(req);
  res.json({ success: true, data: toView(conversation, req.user) });
}

export async function getMessages(req, res) {
  const conversation = await getOwnConversation(req);
  const pagination = getPagination(req.query, { defaultLimit: 50, maxLimit: 500 });
  const { messages, total } = await findMessagesInDB(conversation._id, pagination);
  res.json({
    success: true,
    data: messages.map(({ _id, senderId, text, createdAt }) => ({
      _id,
      text,
      createdAt,
      isMine: senderId.equals(req.user._id),
    })),
    meta: {
      ...paginationMeta(pagination, total),
      unread: toView(conversation, req.user).unread,
    },
  });
}

export async function replyToConversation(req, res) {
  const { text } = validateBody(req.body, { text: TEXT_RULE });
  const conversation = await getOwnConversation(req);
  const { _id, createdAt } = await sendMessage(conversation, req.user, text);
  res.status(201).json({
    success: true,
    message: "Message sent",
    data: { _id, text, createdAt, isMine: true },
  });
}

export async function markConversationRead(req, res) {
  const conversation = await getOwnConversation(req);
  await Promise.all([
    markConversationReadInDB(conversation._id, getSide(conversation, req.user)),
    markNotificationsReadInDB({ userId: req.user._id, link: getLink(conversation) }),
  ]);
  res.json({ success: true, message: "Conversation marked as read" });
}
