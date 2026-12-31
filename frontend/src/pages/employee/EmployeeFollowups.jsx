
import React, { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";

import {
  Search,
  PhoneCall,
  CalendarClock,
  Save,
  CircleCheckBig,
  Clock3,
  MessageSquareText,
  UserRound,
  Building2,
  BellRing,
  History,
  Bell,
  X,
} from "lucide-react";

import { apiUrl } from "../../config/api";
import { socket } from "../../config/socket";

export default function EmployeeFollowups() {
  const [followups, setFollowups] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  // NOTIFICATION STATES
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const { user } = useAuth();

  // LOGGED-IN EMPLOYEE ID
  const currentUserId =
    user?.employeeId?._id ||
    user?.employeeId ||
    user?.uid ||
    user?.id ||
    user?._id ||
    user?.employee?._id ||
    "";

  // FETCH ONLY LOGGED-IN EMPLOYEE'S FOLLOWUPS
  const fetchFollowups = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Authentication token not found. Please log in again.");
      }

      const res = await fetch(apiUrl("/followups/mine"), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to fetch follow-ups");
      }

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : [];

      setFollowups(
        list.map((item) => ({
          ...item,
          id: item._id || item.id,
          leadName: item.clientName || item.leadName || "",
          company: item.companyName || item.company || "",
          note: item.notes || item.note || "",
        }))
      );
    } catch (err) {
      console.error("Error fetching employee follow-ups:", err);
      setFollowups([]);
    } finally {
      setLoading(false);
    }
  };

  // INITIAL LOAD AND FOLLOWUP SOCKET SYNC
  useEffect(() => {
    fetchFollowups();

    if (!socket) return;

    const handleSync = () => {
      fetchFollowups();
    };

    socket.on("followupCreated", handleSync);
    socket.on("followupUpdated", handleSync);

    return () => {
      socket.off("followupCreated", handleSync);
      socket.off("followupUpdated", handleSync);
    };
  }, []);

  // FETCH EMPLOYEE NOTIFICATIONS
  useEffect(() => {
    if (!currentUserId) return;

    let isMounted = true;

    const fetchNotifications = async () => {
      try {
        const res = await fetch(
          apiUrl(
            `/notification?employeeId=${encodeURIComponent(currentUserId)}`
          )
        );

        if (!res.ok) {
          throw new Error("Failed to fetch notifications");
        }

        const data = await res.json();

        if (isMounted) {
          setNotifications(
            Array.isArray(data)
              ? data
              : Array.isArray(data?.data)
                ? data.data
                : []
          );
        }
      } catch (error) {
        console.error("Notification fetching failed:", error);
      }
    };

    const joinEmployeeRoom = () => {
      socket.emit("joinUser", String(currentUserId));
    };

    const handleNewNotification = (notification) => {
      if (!notification) return;

      if (
        notification.employeeId &&
        String(notification.employeeId) !== String(currentUserId)
      ) {
        return;
      }

      // Only accept follow-up notifications on this page
      if (notification.notificationType !== "Follow-up") return;

      if (isMounted) {
        setNotifications((previous) => {
          if (
            notification._id &&
            previous.some((item) => item._id === notification._id)
          ) {
            return previous;
          }

          return [notification, ...previous];
        });
      }
    };

    fetchNotifications();

    if (socket) {
      if (socket.connected) {
        joinEmployeeRoom();
      }

      socket.on("connect", joinEmployeeRoom);
      socket.on("newNotification", handleNewNotification);
    }

    return () => {
      isMounted = false;

      if (socket) {
        socket.off("connect", joinEmployeeRoom);
        socket.off("newNotification", handleNewNotification);
      }
    };
  }, [currentUserId]);

  // SHOW ONLY FOLLOW-UP NOTIFICATIONS
  const followupNotifications = notifications.filter(
    (item) => item.notificationType === "Follow-up"
  );

  // UNREAD NOTIFICATION COUNT
  const unreadCount = followupNotifications.filter(
    (item) => !item.isRead
  ).length;

  // MARK NOTIFICATION AS READ
  const markNotificationAsRead = async (notificationId) => {
    try {
      const res = await fetch(
        apiUrl(`/notification/${notificationId}/read`),
        {
          method: "PATCH",
        }
      );

      if (!res.ok) {
        throw new Error("Failed to mark notification as read");
      }

      setNotifications((previous) =>
        previous.map((item) =>
          item._id === notificationId
            ? { ...item, isRead: true }
            : item
        )
      );
    } catch (error) {
      console.error("Mark notification as read failed:", error);
    }
  };

  if (!user) {
    return null;
  }

  // HANDLE CHANGE
  const handleChange = (id, field, value) => {
    setFollowups((prev) =>
      prev.map((item) =>
        String(item._id || item.id) === String(id)
          ? {
              ...item,
              [field]: value,
            }
          : item
      )
    );
  };

  // UPDATE ONLY THE LOGGED-IN EMPLOYEE'S FOLLOWUP
  const updateFollowup = async (item) => {
    try {
      const followupId = item._id || item.id;
      const token = localStorage.getItem("token");

      if (!followupId) {
        throw new Error("Follow-up ID is missing.");
      }

      if (!token) {
        throw new Error("Authentication token not found. Please log in again.");
      }

      setSavingId(followupId);

      const res = await fetch(
        apiUrl(`/followups/mine/${followupId}`),
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clientName: item.leadName || item.clientName,
            companyName: item.company || item.companyName,
            type: item.type,
            status: item.status,
            date: item.date,
            newNote: item.note,
            author: user?.name || user?.username || "Employee",
            followupCount: (item.followupCount || 1) + 1,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to update follow-up");
      }

      alert("Follow-up updated successfully!");

      await fetchFollowups();
    } catch (error) {
      console.error("Error updating follow-up:", error);
      alert(error.message || "Error updating follow-up.");
    } finally {
      setSavingId(null);
    }
  };

  // SEARCH FOLLOWUPS
  const filteredFollowups = followups.filter((item) => {
    const query = search.toLowerCase().trim();

    return (
      String(item.leadName || "").toLowerCase().includes(query) ||
      String(item.company || "").toLowerCase().includes(query)
    );
  });

  // STATISTICS
  const pendingCount = followups.filter(
    (item) => item.status !== "Completed"
  ).length;

  const completedCount = followups.filter(
    (item) => item.status === "Completed"
  ).length;

  // STATUS DESIGN
  const getStatusStyle = (status) => {
    if (status === "Completed") {
      return "bg-green-100 text-green-700 border-green-200";
    }

    if (status === "In Progress") {
      return "bg-blue-100 text-blue-700 border-blue-200";
    }

    return "bg-orange-100 text-orange-700 border-orange-200";
  };

  const stats = [
    {
      title: "Total Follow-ups",
      value: followups.length,
      subtitle: "Your assigned follow-up records",
      icon: BellRing,
      iconStyle: "bg-blue-50 text-[#2563a9]",
    },
    {
      title: "Pending Calls",
      value: pendingCount,
      subtitle: "Waiting for action",
      icon: Clock3,
      iconStyle: "bg-orange-50 text-orange-600",
    },
    {
      title: "Completed",
      value: completedCount,
      subtitle: "Successfully completed",
      icon: CircleCheckBig,
      iconStyle: "bg-green-50 text-green-600",
    },
  ];

  return (
    <div className="min-h-screen bg-[#f3f0eb] text-gray-900 pb-10">

      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border-b border-gray-200 px-4 md:px-8 py-5">

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center">
            <PhoneCall className="w-6 h-6 text-[#2563a9]" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-[#023167]">
              Follow-ups
            </h1>

            <p className="text-sm text-gray-500 mt-1">
              Manage your assigned client communication and reminders
            </p>
          </div>
        </div>

        {/* NOTIFICATION BUTTON AND SEARCH */}
        <div className="flex items-center gap-3 w-full lg:w-auto">

          {/* NOTIFICATION BELL */}
          <div className="relative shrink-0">

            <button
              type="button"
              onClick={() => setShowNotifications((prev) => !prev)}
              className="relative w-11 h-11 flex items-center justify-center rounded-xl border border-gray-200 bg-white hover:bg-blue-50 transition"
            >
              <Bell className="w-5 h-5 text-[#2563a9]" />

              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {/* NOTIFICATION DROPDOWN */}
            {showNotifications && (
              <div className="absolute right-0 top-14 z-50 w-[320px] sm:w-[380px] max-h-[450px] overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl">

                <div className="flex items-center justify-between p-4 border-b border-gray-100">

                  <div>
                    <h3 className="font-bold text-[#0b2b57]">
                      Notifications
                    </h3>

                    <p className="text-xs text-gray-500 mt-1">
                      Your follow-up updates and reminders
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="p-1 rounded-lg hover:bg-gray-100"
                  >
                    <X size={18} />
                  </button>

                </div>

                {followupNotifications.length === 0 ? (

                  <div className="p-8 text-center">
                    <Bell className="w-9 h-9 text-gray-300 mx-auto mb-3" />

                    <p className="text-sm font-semibold text-gray-600">
                      No notifications yet
                    </p>

                    <p className="text-xs text-gray-400 mt-1">
                      New assignments and overdue reminders will appear here.
                    </p>
                  </div>

                ) : (

                  <div>
                    {followupNotifications.map((item) => (
                      <button
                        type="button"
                        key={item._id}
                        onClick={() => {
                          if (!item.isRead && item._id) {
                            markNotificationAsRead(item._id);
                          }
                        }}
                        className={`w-full text-left p-4 border-b border-gray-100 hover:bg-blue-50 transition ${
                          !item.isRead ? "bg-blue-50/50" : "bg-white"
                        }`}
                      >

                        <div className="flex items-start gap-3">

                          <div className="w-9 h-9 shrink-0 rounded-full bg-blue-100 flex items-center justify-center">
                            <BellRing className="w-4 h-4 text-[#2563a9]" />
                          </div>

                          <div className="flex-1 min-w-0">

                            <p className="text-sm font-semibold text-[#0b2b57]">
                              {item.title}
                            </p>

                            <p className="text-xs text-gray-600 mt-1">
                              {item.sub}
                            </p>

                            <p className="text-[11px] text-gray-400 mt-2">
                              {item.time || "Recently"}
                            </p>

                          </div>

                          {!item.isRead && (
                            <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                          )}

                        </div>

                      </button>
                    ))}
                  </div>

                )}

              </div>
            )}

          </div>

          {/* SEARCH */}
          <div className="flex items-center border border-gray-300 bg-gray-50 rounded-xl px-3 py-2.5 flex-1 lg:w-80 lg:flex-none">
            <Search size={17} className="text-gray-500 shrink-0" />

            <input
              type="text"
              placeholder="Search by client or company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ml-2 w-full outline-none text-sm bg-transparent text-gray-800 placeholder-gray-400"
            />
          </div>

        </div>
      </div>

      <div className="p-4 md:p-6 lg:p-8">

        {/* STAT CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-7">

          {stats.map((stat) => (
            <div
              key={stat.title}
              className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm"
            >
              <div className="flex items-center justify-between mb-4">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.iconStyle}`}
                >
                  <stat.icon className="w-5 h-5" />
                </div>

                <span className="text-xs font-semibold text-gray-400">
                  CRM Overview
                </span>
              </div>

              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                {stat.title}
              </p>

              <h2 className="text-3xl font-bold text-[#0b2b57] mt-2">
                {stat.value}
              </h2>

              <p className="text-xs text-gray-400 mt-2">
                {stat.subtitle}
              </p>
            </div>
          ))}
        </div>

        {/* FOLLOWUP LIST HEADER */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">

          <div>
            <h2 className="text-lg font-bold text-[#0b2b57]">
              Follow-up List
            </h2>

            <p className="text-xs text-gray-500 mt-1">
              View and update your follow-up activities
            </p>
          </div>

          <span className="bg-blue-50 text-[#2563a9] px-3 py-1.5 rounded-lg text-xs font-bold w-fit">
            {filteredFollowups.length} Records
          </span>
        </div>

        {/* LOADING */}
        {loading ? (

          <div className="bg-white border border-gray-200 rounded-xl py-16 text-center shadow-sm">
            <div className="w-9 h-9 border-4 border-blue-100 border-t-[#2563a9] rounded-full animate-spin mx-auto mb-4" />

            <p className="text-sm text-gray-500">
              Loading your follow-ups...
            </p>
          </div>

        ) : filteredFollowups.length === 0 ? (

          /* EMPTY STATE */
          <div className="bg-white border border-gray-200 rounded-xl p-12 text-center shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center mx-auto mb-4">
              <PhoneCall className="w-8 h-8 text-[#2563a9]" />
            </div>

            <h2 className="text-xl font-bold text-[#0b2b57] mb-2">
              No Follow-ups Found
            </h2>

            <p className="text-sm text-gray-500">
              No follow-up records are currently assigned to you.
            </p>
          </div>

        ) : (

          /* FOLLOWUP CARDS */
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">

            {filteredFollowups.map((item) => (

              <div
                key={item.id}
                className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-sm hover:shadow-md transition-shadow duration-200"
              >

                {/* CARD HEADER */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">

                  <div className="flex items-start gap-3 min-w-0">

                    <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                      <UserRound className="w-5 h-5 text-[#2563a9]" />
                    </div>

                    <div className="min-w-0 flex-1">

                      <input
                        type="text"
                        value={item.leadName || ""}
                        onChange={(e) =>
                          handleChange(item.id, "leadName", e.target.value)
                        }
                        placeholder="Lead name"
                        className="w-full min-w-0 text-base font-bold text-[#0b2b57] bg-transparent border-b border-transparent hover:border-gray-200 focus:border-[#2563a9] outline-none pb-1"
                      />

                      <div className="flex items-center gap-2 mt-2">
                        <Building2 className="w-4 h-4 text-gray-400 shrink-0" />

                        <input
                          type="text"
                          value={item.company || ""}
                          onChange={(e) =>
                            handleChange(item.id, "company", e.target.value)
                          }
                          placeholder="Company name"
                          className="w-full min-w-0 text-sm text-gray-500 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-[#2563a9] outline-none pb-1"
                        />
                      </div>
                    </div>
                  </div>

                  <select
                    value={item.status || "Pending"}
                    onChange={(e) =>
                      handleChange(item.id, "status", e.target.value)
                    }
                    className={`border rounded-lg px-3 py-2 text-xs font-semibold outline-none cursor-pointer ${getStatusStyle(item.status)}`}
                  >
                    <option value="New">New</option>
                    <option value="Pending">Pending</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>

                {/* FOLLOWUP COUNT */}
                <div className="bg-[#f8fafc] border border-gray-100 rounded-xl p-4 mb-4">
                  <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">
                    Follow-up Count
                  </p>

                  <div className="flex items-center gap-2">
                    <BellRing className="w-5 h-5 text-[#2563a9]" />

                    <h2 className="text-2xl font-bold text-[#0b2b57]">
                      {item.followupCount || 1}
                    </h2>
                  </div>
                </div>

                {/* TYPE AND DATE */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">

                  <div className="border border-gray-200 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <PhoneCall className="w-4 h-4 text-[#2563a9]" />

                      <p className="text-xs font-semibold text-gray-500">
                        Follow-up Type
                      </p>
                    </div>

                    <select
                      value={item.type || "Call"}
                      onChange={(e) =>
                        handleChange(item.id, "type", e.target.value)
                      }
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm font-semibold text-gray-800 outline-none focus:border-[#2563a9]"
                    >
                      <option value="Call">Call</option>
                      <option value="Meeting">Meeting</option>
                      <option value="Demo">Demo</option>
                      <option value="Email">Email</option>
                    </select>
                  </div>

                  <div className="border border-gray-200 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <CalendarClock className="w-4 h-4 text-[#2563a9]" />

                      <p className="text-xs font-semibold text-gray-500">
                        Scheduled Date
                      </p>
                    </div>

                    <input
                      type="date"
                      value={item.date || ""}
                      onChange={(e) =>
                        handleChange(item.id, "date", e.target.value)
                      }
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#2563a9]"
                    />
                  </div>
                </div>

                {/* NOTES */}
                <div className="border border-gray-200 rounded-xl p-4 mb-4">
                  <div className="flex items-center gap-2 mb-3">
                    <MessageSquareText className="w-4 h-4 text-[#2563a9]" />

                    <p className="text-xs font-semibold text-gray-500">
                      Notes
                    </p>
                  </div>

                  <textarea
                    value={item.note || ""}
                    onChange={(e) =>
                      handleChange(item.id, "note", e.target.value)
                    }
                    rows={3}
                    placeholder="Enter follow-up notes..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm text-gray-800 outline-none resize-none focus:border-[#2563a9] placeholder-gray-400"
                  />
                </div>

                {/* FOLLOWUP HISTORY */}
                <div className="border border-gray-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-4">
                    <History className="w-4 h-4 text-[#2563a9]" />

                    <p className="text-xs font-semibold text-gray-500">
                      Follow-up History
                    </p>
                  </div>

                  {Array.isArray(item.history) && item.history.length > 0 ? (

                    <div className="space-y-4">
                      {item.history.map((history, index) => (
                        <div
                          key={index}
                          className="border-l-2 border-[#2563a9] pl-4"
                        >
                          <p className="text-xs font-semibold text-[#2563a9]">
                            {history.date}
                          </p>

                          <p className="text-sm text-gray-600 mt-1">
                            {history.note}
                          </p>
                        </div>
                      ))}
                    </div>

                  ) : (

                    <p className="text-xs text-gray-400">
                      No follow-up history available.
                    </p>

                  )}
                </div>

                {/* SAVE BUTTON */}
                <button
                  type="button"
                  onClick={() => updateFollowup(item)}
                  disabled={savingId === (item._id || item.id)}
                  className="mt-5 w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-[#2563a9] hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />

                  {savingId === (item._id || item.id)
                    ? "Saving..."
                    : "Save Follow-up"}
                </button>

              </div>
            ))}

          </div>
        )}
      </div>
    </div>
  );
}
