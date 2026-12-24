
import React, { useState} from "react";
import { useRef } from "react";
import {
  Smile,
  Paperclip,
  Send,
  MoreVertical,
  Pencil,
  Trash2,
  X,
  Check,
} from "lucide-react";

import {
  sendAdminMessage,
  takeOverConversation,
  createHumanHandoff,
  editConversationMessage,
  deleteConversationMessage,
} from "../services/api";

// =====================================================
// DATE HELPERS
// =====================================================

const getDateLabel = (timestamp) => {
  if (!timestamp) return "";

  const messageDate = new Date(timestamp);

  if (Number.isNaN(messageDate.getTime())) return "";

  const today = new Date();

  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a, b) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (sameDay(messageDate, today)) return "Today";

  if (sameDay(messageDate, yesterday)) return "Yesterday";

  const daysDifference = Math.floor(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()) -
      new Date(
        messageDate.getFullYear(),
        messageDate.getMonth(),
        messageDate.getDate()
      )) / 86400000
  );

  if (daysDifference >= 0 && daysDifference < 7) {
    return messageDate.toLocaleDateString("en-IN", {
      weekday: "long",
    });
  }

  return messageDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

// =====================================================
// COMPONENT
// =====================================================

export default function ChatWindow({ conversation }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [takingOver, setTakingOver] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");

  const [menuMessageId, setMenuMessageId] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // =====================================================
  // TAKE OVER
  // =====================================================

  const handleTakeOver = async () => {
    if (!conversation?.id) return;

    try {
      setTakingOver(true);

      await takeOverConversation(conversation.id);

      const lastMessage =
        conversation.messages?.[
          conversation.messages.length - 1
        ];

      await createHumanHandoff({
        conversation_id: conversation.id,

        employee_name:
          conversation.name ||
          conversation.contactName ||
          "Unknown Employee",

        message:
          lastMessage?.text ||
          lastMessage?.message ||
          "Conversation requires human assistance.",

        source: "conversation",
      });

      window.location.reload();
    } catch (error) {
      console.error("Take over error:", error);
      alert("Failed to take over conversation.");
    } finally {
      setTakingOver(false);
    }
  };

  // =====================================================
  // SEND MESSAGE
  // =====================================================

  const handleSend = async () => {
    const trimmedMessage = message.trim();

    if (!trimmedMessage || !conversation?.id) return;

    try {
      setSending(true);

      await sendAdminMessage(
        conversation.id,
        trimmedMessage
      );

      setMessage("");

      window.location.reload();
    } catch (error) {
      console.error("Send message error:", error);
      alert("Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  // =====================================================
  // START EDITING
  // =====================================================

  const handleStartEdit = (chatMessage) => {
    setEditingId(chatMessage.id);
    setEditingText(
      chatMessage.text || chatMessage.message || ""
    );
    setMenuMessageId(null);
  };

  // =====================================================
  // SAVE EDITED MESSAGE
  // =====================================================

  const handleSaveEdit = async () => {
    const updatedText = editingText.trim();

    if (!updatedText || !editingId) return;

    try {
      setSavingEdit(true);

      await editConversationMessage(
        conversation.id,
        editingId,
        updatedText
      );

      setEditingId(null);
      setEditingText("");

      window.location.reload();
    } catch (error) {
      console.error("Edit message error:", error);
      alert(error.message || "Failed to edit message.");
    } finally {
      setSavingEdit(false);
    }
  };

  // =====================================================
  // DELETE MESSAGE
  // =====================================================

  const handleDeleteMessage = async (messageId) => {
    if (!messageId) {
      alert("Message ID is missing. Please refresh the page.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this message?"
    );

    if (!confirmed) return;

    try {
      await deleteConversationMessage(
        conversation.id,
        messageId
      );

      setMenuMessageId(null);

      window.location.reload();
    } catch (error) {
      console.error("Delete message error:", error);
      alert(error.message || "Failed to delete message.");
    }
  };

  // =====================================================
  // NO CONVERSATION
  // =====================================================

  if (!conversation) {
    return (
      <div className="chat-window">
        <div className="empty-chat">
          Select a conversation
        </div>
      </div>
    );
  }

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="chat-window">

      {/* CHAT HEADER */}

      <div className="chat-header">
        <div className="chat-user">

          <div className="chat-avatar">
            {(
              conversation.name ||
              conversation.contactName ||
              "U"
            )
              .charAt(0)
              .toUpperCase()}
          </div>

          <div>
            <div className="chat-user-name">
              {conversation.name ||
                conversation.contactName ||
                "Unknown Contact"}
            </div>

            <div className="chat-phone">
              {conversation.phone || "No phone number"}
            </div>
          </div>
        </div>

        <div className="chat-header-actions">

          <span className="ai-handled">
            {conversation.handledBy === "Human"
              ? "Human Handled"
              : "AI Handled"}
          </span>

          {conversation.handledBy !== "Human" && (
            <button
              type="button"
              className="take-over-btn"
              onClick={handleTakeOver}
              disabled={takingOver}
            >
              {takingOver ? "Taking Over..." : "Take Over"}
            </button>
          )}

          <button
            type="button"
            className="view-contact-btn"
          >
            View Contact
          </button>

          <button
            type="button"
            className="more-btn"
          >
            ⋮
          </button>
        </div>
      </div>

      {/* MESSAGES */}

      <div className="messages">

        {!conversation.messages?.length ? (
          <div className="empty-chat">
            No messages in this conversation
          </div>
        ) : (
          conversation.messages.map((chatMessage, index) => {
            const isUser =
              chatMessage.from === "user" ||
              chatMessage.sender === "customer";

            const isHuman =
              chatMessage.from === "human" ||
              chatMessage.sender === "agent";

            const previousMessage =
              conversation.messages[index - 1];

            const currentDate = getDateLabel(
              chatMessage.timestamp
            );

            const previousDate = previousMessage
              ? getDateLabel(previousMessage.timestamp)
              : null;

            const showDate =
              index === 0 || currentDate !== previousDate;

            const isEditing =
              editingId === chatMessage.id;

            return (
              <React.Fragment
                key={chatMessage.id || `${chatMessage.timestamp}-${index}`}
              >

                {/* DATE SEPARATOR */}

                {showDate && (
                  <div className="chat-date-separator">
                    <span>{currentDate}</span>
                  </div>
                )}

                {/* MESSAGE */}

                <div
                  className={`message-row ${
                    isUser ? "message-left" : "message-right"
                  }`}
                >

                  <div
                    className={`message-bubble ${
                      isUser
                        ? "user-message"
                        : isHuman
                          ? "human-message"
                          : "ai-message"
                    }`}
                  >

                    {isEditing ? (
                      <div className="message-edit-area">

                        <textarea
                          value={editingText}
                          onChange={(e) =>
                            setEditingText(e.target.value)
                          }
                          autoFocus
                        />

                        <div className="message-edit-actions">

                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingText("");
                            }}
                            title="Cancel"
                          >
                            <X size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={handleSaveEdit}
                            disabled={
                              savingEdit || !editingText.trim()
                            }
                            title="Save changes"
                          >
                            <Check size={17} />
                          </button>

                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="message-text">
                          {chatMessage.text ||
                            chatMessage.message ||
                            ""}
                        </div>

                        <div className="message-meta">

                          {chatMessage.isEdited && (
                            <span className="message-edited">
                              Edited
                            </span>
                          )}

                          <span className="message-time">
                            {chatMessage.time || ""}
                          </span>

                          {/* ADMIN MESSAGE MENU */}

                          {isHuman && (
                            <div className="message-menu-wrapper">

                              <button
                                type="button"
                                className="message-menu-trigger"
                                onClick={() =>
                                  setMenuMessageId(
                                    menuMessageId === chatMessage.id
                                      ? null
                                      : chatMessage.id
                                  )
                                }
                                title="Message options"
                              >
                                <MoreVertical size={16} />
                              </button>

                              {menuMessageId === chatMessage.id && (
                                <div className="message-options-menu">

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStartEdit(chatMessage)
                                    }
                                  >
                                    <Pencil size={15} />
                                    Edit message
                                  </button>

                                  <button
                                    type="button"
                                    className="delete-message-option"
                                    onClick={() =>
                                      handleDeleteMessage(chatMessage.id)
                                    }
                                  >
                                    <Trash2 size={15} />
                                    Delete message
                                  </button>

                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}

                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* MESSAGE INPUT */}

      <div className="chat-input-area">

        <div className="chat-input">

          <input
            type="text"
            placeholder="Reply as admin..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !sending) {
                handleSend();
              }
            }}
            disabled={sending}
          />

          <button type="button" disabled={sending}>
            <Smile size={20} />
          </button>

          <button type="button" disabled={sending}>
            <Paperclip size={20} />
          </button>

        </div>

        <button
          type="button"
          className="send-button"
          onClick={handleSend}
          disabled={sending || !message.trim()}
        >
          <span>{sending ? "Sending..." : "Send"}</span>
          <Send size={17} />
        </button>

      </div>
    </div>
  );
}
