
const express = require("express");
const router = express.Router();

const Followup = require("../models/Followup");
const Lead = require("../models/Leads");
const Notification = require("../models/CommunicationModels/Notifications");
const { getIO } = require("../Socket");
const { protect } = require("../middlewares/authMiddleware");

// --------------------------------------------------
// HELPER: FIND FOLLOWUPS BELONGING TO AN EMPLOYEE
// --------------------------------------------------

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getEmployeeFollowupFilter = async (userId) => {
  // Find leads assigned to the logged-in User ID
  const assignedLeads = await Lead.find({
    assignedTo: String(userId),
  })
    .select("name email company")
    .lean();

  const conditions = [
    // Direct follow-up assignment
    { assignedTo: String(userId) },
  ];

  const emails = [
    ...new Set(
      assignedLeads
        .map((lead) => String(lead.email || "").trim().toLowerCase())
        .filter(Boolean)
    ),
  ];

  if (emails.length > 0) {
    conditions.push({
      email: { $in: emails },
    });
  }

  // Fallback for older follow-ups without a matching assignedTo ID
  assignedLeads.forEach((lead) => {
    const leadName = String(lead.name || "").trim();
    const company = String(lead.company || "").trim();

    if (!leadName) return;

    const condition = {
      clientName: new RegExp(`^${escapeRegex(leadName)}$`, "i"),
    };

    if (company) {
      condition.companyName = new RegExp(
        `^${escapeRegex(company)}$`,
        "i"
      );
    }

    conditions.push(condition);
  });

  return { $or: conditions };
};

// --------------------------------------------------
// HELPER: UPDATE FOLLOWUP
// --------------------------------------------------

const saveFollowupUpdate = async (existing, body, employeeOnly = false) => {
  const { newNote, author, ...updateFields } = body;

  // Employees cannot change ownership of a follow-up
  if (employeeOnly) {
    delete updateFields.assignedTo;
  }

  if (
    updateFields.date ||
    updateFields.followupTime ||
    updateFields.nextFollowupDate
  ) {
    if (updateFields.reminderSent === undefined) {
      updateFields.reminderSent = false;
    }
  }

  let history =
    updateFields.history !== undefined
      ? updateFields.history
      : existing.history || [];

  delete updateFields.history;

  if (typeof newNote === "string" && newNote.trim()) {
    history.push({
      date: new Date().toLocaleDateString(),
      note: newNote.trim(),
      author: author || "User",
      createdAt: new Date(),
    });

    updateFields.notes = newNote.trim();
  }

  return Followup.findByIdAndUpdate(
    existing._id,
    {
      ...updateFields,
      history,
    },
    { new: true }
  );
};

// --------------------------------------------------
// CREATE FOLLOWUP (EXISTING ADMIN FUNCTIONALITY)
// --------------------------------------------------

router.post("/", async (req, res) => {
  try {
    const followupData = { ...req.body };

    if (!followupData.date) {
      followupData.date = new Date().toISOString().split("T")[0];
    }

    const followup = await Followup.create(followupData);

    const io = getIO();

    if (io) {
      io.emit("followupCreated", followup);
    }

    // Notification for assigned employee
    const targetEmp = followup.assignedTo;

    if (targetEmp) {
      try {
        const notif = await Notification.create({
          title: `New Follow-up Assigned: ${followup.clientName || "Client"}`,
          sub: "Follow-up Management",
          notificationType: "Follow-up",
          employeeId: String(targetEmp),
        });

        if (io) {
          io.to(`user_${targetEmp}`).emit("newNotification", notif);
        }
      } catch (nErr) {
        console.warn(
          "Followup notification creation error:",
          nErr.message
        );
      }
    }

    res.status(201).json(followup);
  } catch (error) {
    console.error("Error creating followup:", error);
    res.status(500).json({ message: error.message });
  }
});

// --------------------------------------------------
// TEST FOLLOWUP REMINDER
// --------------------------------------------------

router.post("/test-reminder", async (req, res) => {
  try {
    const io = getIO();

    const testData = {
      title: "⏰ Test Follow-up Reminder Alert",
      message:
        "Notification system is 100% working fine! Live socket alert received successfully.",
    };

    if (io) {
      io.emit("followupReminder", testData);
    }

    res.status(200).json({
      success: true,
      message: "Test reminder broadcasted via Socket.io",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// --------------------------------------------------
// GET FOLLOWUPS FOR LOGGED-IN EMPLOYEE
// IMPORTANT: Keep this route before router.get("/:id")
// --------------------------------------------------

router.get("/mine", protect, async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");

    if (!userId) {
      return res.status(401).json({
        message: "User authentication required",
      });
    }

    const employeeFilter = await getEmployeeFollowupFilter(userId);

    const followups = await Followup.find(employeeFilter)
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json(followups);
  } catch (error) {
    console.error("Error fetching employee followups:", error);

    res.status(500).json({
      message: error.message,
    });
  }
});

// --------------------------------------------------
// GET ALL FOLLOWUPS (EXISTING ADMIN FUNCTIONALITY)
// --------------------------------------------------

router.get("/", async (req, res) => {
  try {
    const followups = await Followup.find()
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json(followups);
  } catch (error) {
    console.error("Error fetching followups:", error);

    res.status(500).json({
      message: error.message,
    });
  }
});

// --------------------------------------------------
// GET FOLLOWUP BY ID
// --------------------------------------------------

router.get("/:id", async (req, res) => {
  try {
    const followup = await Followup.findById(req.params.id);

    if (!followup) {
      return res.status(404).json({
        message: "Followup not found",
      });
    }

    res.status(200).json(followup);
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});

// --------------------------------------------------
// UPDATE EMPLOYEE'S OWN FOLLOWUP
// --------------------------------------------------

router.put("/mine/:id", protect, async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || "");

    if (!userId) {
      return res.status(401).json({
        message: "User authentication required",
      });
    }

    const employeeFilter = await getEmployeeFollowupFilter(userId);

    const existing = await Followup.findOne({
      _id: req.params.id,
      ...employeeFilter,
    });

    if (!existing) {
      return res.status(404).json({
        message: "Followup not found or you do not have permission to update it",
      });
    }

    const updatedFollowup = await saveFollowupUpdate(
      existing,
      req.body,
      true
    );

    const io = getIO();

    if (io) {
      io.emit("followupUpdated", updatedFollowup);
    }

    res.status(200).json(updatedFollowup);
  } catch (error) {
    console.error("Error updating employee followup:", error);

    res.status(500).json({
      message: error.message,
    });
  }
});

// --------------------------------------------------
// UPDATE FOLLOWUP (EXISTING ADMIN FUNCTIONALITY)
// --------------------------------------------------

router.put("/:id", async (req, res) => {
  try {
    const existing = await Followup.findById(req.params.id);

    if (!existing) {
      return res.status(404).json({
        message: "Followup not found",
      });
    }

    const updatedFollowup = await saveFollowupUpdate(
      existing,
      req.body,
      false
    );

    const io = getIO();

    if (io) {
      io.emit("followupUpdated", updatedFollowup);
    }

    res.status(200).json(updatedFollowup);
  } catch (error) {
    console.error("Error updating followup:", error);

    res.status(500).json({
      message: error.message,
    });
  }
});

// --------------------------------------------------
// DELETE FOLLOWUP (EXISTING FUNCTIONALITY)
// --------------------------------------------------

router.delete("/:id", async (req, res) => {
  try {
    await Followup.findByIdAndDelete(req.params.id);

    const io = getIO();

    if (io) {
      io.emit("followupUpdated", {
        deletedId: req.params.id,
      });
    }

    res.status(200).json({
      success: true,
      message: "Followup deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});

module.exports = router;
