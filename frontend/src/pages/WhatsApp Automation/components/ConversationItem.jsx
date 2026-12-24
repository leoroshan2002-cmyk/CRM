
import React from "react";
import { MessageCircle, Trash2 } from "lucide-react";

export default function ConversationItem({
  convo,
  onClick,
  onDelete,
  deleting = false,
}) {
  const initial = convo.name?.charAt(0).toUpperCase() || "?";

  const handleDelete = (event) => {
    // Prevent clicking the delete icon from opening the conversation
    event.preventDefault();
    event.stopPropagation();

    if (!deleting && onDelete) {
      onDelete(convo);
    }
  };

  return (
    <div
      className="conversation-item"
      onClick={onClick}
    >
      <div className="conversation-avatar">
        {initial}
      </div>

      <div className="conversation-info">
        <div className="conversation-top">
          <strong>{convo.name || "Unknown Contact"}</strong>

          <span className="conversation-time">
            {convo.time || ""}
          </span>
        </div>

        <div className="conversation-bottom">
          <span className="conversation-message">
            {convo.message || "No messages yet"}
          </span>

          <div className="conversation-actions">
            <MessageCircle
              size={18}
              className="whatsapp-icon"
            />

            <button
              type="button"
              className="conversation-delete-btn"
              onClick={handleDelete}
              disabled={deleting}
              title="Delete conversation"
              aria-label="Delete conversation"
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
