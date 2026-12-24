
import React, { useState } from "react";
import { Search } from "lucide-react";
import ConversationItem from "./ConversationItem";

export default function ConversationList({
  items = [],
  onSelect,
  onDelete,
  deletingId,
}) {
  const [search, setSearch] = useState("");

  // =========================================
  // SEARCH CONVERSATIONS
  // =========================================

  const filteredItems = items.filter((item) =>
    (item.name || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="conversation-list-wrapper">

      {/* SEARCH */}

      <div className="conversation-search-box">
        <Search size={18} />

        <input
          type="text"
          placeholder="Search conversations..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* CONVERSATION LIST */}

      <div className="convo-list">

        {filteredItems.length > 0 ? (
          filteredItems.map((item) => (
            <ConversationItem
              key={item.id || item._id}
              convo={item}
              onClick={() => onSelect?.(item)}
              onDelete={onDelete}
              deleting={String(deletingId) === String(item.id || item._id)}
            />
          ))
        ) : (
          <div className="empty-conversations">
            No conversations found.
          </div>
        )}

      </div>

    </div>
  );
}
