const Followup = require("../models/Followup");
const Notification = require("../models/CommunicationModels/Notifications");
const { getIO } = require("../Socket");
const mongoose = require("mongoose");

let schedulerStarted = false;
let schedulerRunning = false;

const checkFollowupReminders = async () => {
  if (schedulerRunning) return;

  if (mongoose.connection.readyState !== 1) {
    console.warn("[FollowupScheduler] Database not connected");
    return;
  }

  schedulerRunning = true;

  try {
    const io = getIO();
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    const pendingFollowups = await Followup.find({
      status: { $ne: "Completed" },
      isCompleted: { $ne: true },
      reminderSent: { $ne: true },
      assignedTo: { $exists: true, $nin: ["", null] },
    }).maxTimeMS(5000);

    for (const item of pendingFollowups) {
      let isOverdue = false;

      // Prefer nextFollowupDate when available.
      if (item.nextFollowupDate) {
        const dueDate = new Date(item.nextFollowupDate);
        isOverdue = !isNaN(dueDate.getTime()) && dueDate < now;
      } else if (item.date) {
        const dateValue = String(item.date).trim();

        // Date-only values become overdue after that calendar day.
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
          isOverdue = dateValue < todayStr;
        } else {
          const dueDate = new Date(dateValue);
          isOverdue = !isNaN(dueDate.getTime()) && dueDate < now;
        }
      }

      // Do not notify for today's or future follow-ups.
      if (!isOverdue) continue;

      // Claim this follow-up first to prevent duplicate notifications.
      const claimedFollowup = await Followup.findOneAndUpdate(
        {
          _id: item._id,
          reminderSent: { $ne: true },
        },
        {
          $set: { reminderSent: true },
        },
        { new: true }
      );

      if (!claimedFollowup) continue;

      try {
        const employeeId = String(item.assignedTo);

        const notif = await Notification.create({
          title: `⚠️ Overdue Follow-up: ${item.clientName || "Client"}`,
          sub: `Your follow-up (${item.type || "Call"}) is overdue. Please update its status.`,
          notificationType: "Follow-up",
          employeeId,
        });

        if (io) {
          io.to(`user_${employeeId}`).emit("newNotification", notif);
        }

        console.log(
          `[FollowupScheduler] Overdue notification sent: ${item.clientName} (${item._id})`
        );
      } catch (notificationError) {
        // Allow the scheduler to retry if notification creation fails.
        await Followup.findByIdAndUpdate(item._id, {
          $set: { reminderSent: false },
        });

        console.error(
          "[FollowupScheduler] Notification creation failed:",
          notificationError.message
        );
      }
    }
  } catch (error) {
    console.error(
      "[FollowupScheduler] Scheduler error:",
      error.message
    );
  } finally {
    schedulerRunning = false;
  }
};

const startFollowupReminderScheduler = () => {
  if (schedulerStarted) {
    console.log("[FollowupScheduler] Already running");
    return;
  }

  schedulerStarted = true;

  console.log("[FollowupScheduler] Overdue follow-up scheduler started");

  // Check once when the server starts.
  checkFollowupReminders();

  // Then check every 60 seconds.
  setInterval(checkFollowupReminders, 60 * 1000);
};

module.exports = {
  startFollowupReminderScheduler,
  checkFollowupReminders,
};