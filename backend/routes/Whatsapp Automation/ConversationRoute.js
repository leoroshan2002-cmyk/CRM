const express = require("express");

const router = express.Router();
const User = require("../../models/User");
const Conversation = require("../../models/Conversation");

// =========================================================
// GET ALL CONVERSATIONS WITH CRM CONTACT NAMES
// =========================================================


router.get("/", async (req, res) => {
  try {
    // Fetch all WhatsApp conversations
    const conversations = await Conversation.find()
      .sort({ updatedAt: -1 })
      .lean();

    // Fetch CRM employees from the users collection
    const users = await User.find({
      role: "Employee",
      "profile.phone": { $exists: true, $ne: "" },
    })
      .select("name firstName lastName phone profile")
      .lean();

    console.log("========== CRM USER MATCH DEBUG ==========");

    console.log(
      "CRM USERS:",
      users.map((user) => ({
        name: user.name,
        phone: user.phone,
        profilePhone: user.profile?.phone,
      }))
    );

    console.log(
      "WHATSAPP CONVERSATIONS:",
      conversations.map((convo) => ({
        phone: convo.phone,
        contactName: convo.contactName,
      }))
    );

    // Normalize phone numbers
    const normalizePhone = (phone) =>
      String(phone || "").replace(/\D/g, "");

    // Create CRM user phone-number map
    const userMap = new Map();

    users.forEach((user) => {
      const phone = normalizePhone(
        user.profile?.phone || user.phone
      );

      if (!phone) return;

      const userName =
        user.name ||
        `${user.firstName || ""} ${user.lastName || ""}`.trim();

      if (!userName) return;

      userMap.set(phone, userName);

      // Support country-code differences
      if (phone.length >= 10) {
        userMap.set(phone.slice(-10), userName);
      }
    });

    // Match CRM users with WhatsApp conversations
    const updatedConversations = conversations.map(
      (conversation) => {
        const phone = normalizePhone(conversation.phone);

        const crmName = phone
          ? userMap.get(phone) ||
            (phone.length >= 10
              ? userMap.get(phone.slice(-10))
              : null)
          : null;

        return {
          ...conversation,
          crmContactName:
            crmName ||
            conversation.contactName ||
            "Unknown Contact",
        };
      }
    );

    console.log("CRM USER MATCHING COMPLETED");
    console.log("==========================================");

    return res.status(200).json(updatedConversations);

  } catch (error) {
    console.error("Conversation GET Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// GET SINGLE CONVERSATION
// =========================================================

router.get("/:id", async (req, res) => {
  try {

    const conversation =
      await Conversation.findById(
        req.params.id
      );

    if (!conversation) {

      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    res.status(200).json({
      success: true,
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Conversation GET BY ID Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// CREATE NEW CONVERSATION
// =========================================================

router.post("/", async (req, res) => {
  try {

    console.log(
      "Creating conversation:",
      req.body
    );

    const conversation =
      await Conversation.create(req.body);

    res.status(201).json({
      success: true,
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Conversation CREATE Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
      errors: error.errors,
    });
  }
});


// =========================================================
// ADD MESSAGE
// =========================================================

router.post("/:id/messages", async (req, res) => {
  console.log("AGENT MESSAGE ROUTE CALLED:", {
  conversationId: req.params.id,
  sender: req.body?.sender,
  message: req.body?.message,
  time: new Date().toISOString(),
});
  try {
    const { sender, message } = req.body || {};

    if (!sender || !message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "sender and message are required",
      });
    }

    if (!["customer", "ai", "agent"].includes(sender)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sender",
      });
    }

    const conversation = await Conversation.findById(req.params.id);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // ================================================
    // SEND ADMIN / HR REPLY TO EMPLOYEE'S WHATSAPP
    // ================================================

    if (sender === "agent") {
      if (!conversation.phone) {
        return res.status(400).json({
          success: false,
          message: "Employee WhatsApp phone number is missing.",
        });
      }

      const pythonBaseUrl = (
        process.env.WHATSAPP_PYTHON_API_URL ||
        "http://127.0.0.1:8000"
      ).replace(/\/$/, "");

      const whatsappResponse = await fetch(
        `${pythonBaseUrl}/api/whatsapp/send`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            phone_number: conversation.phone,
            message: message.trim(),
          }),
        }
      );

      const whatsappResult = await whatsappResponse.json();

      if (!whatsappResponse.ok || !whatsappResult.success) {
        console.error(
          "WhatsApp send failed:",
          whatsappResult
        );

        return res.status(502).json({
          success: false,
          message:
            whatsappResult.message ||
            "Failed to send WhatsApp message.",
        });
      }

      // Python already sends the WhatsApp message
      // and saves the agent message through the CRM API.
      // Do not push it again here.
      conversation.messages.push({
         sender: "agent",
         message: message.trim(),
         timestamp: new Date(),
      });

      conversation.handledBy = "Human";
      await conversation.save();

      return res.status(200).json({
        success: true,
        message: "WhatsApp message sent successfully.",
        data: whatsappResult,
      });
    }

    // ================================================
    // SAVE CUSTOMER / AI MESSAGE
    // ================================================

    conversation.messages.push({
      sender,
      message: message.trim(),
      timestamp: new Date(),
    });

    if (sender === "ai") {
      conversation.handledBy = "AI";
    }

    await conversation.save();

    return res.status(201).json({
      success: true,
      data: conversation,
    });

  } catch (error) {
    console.error("Message CREATE Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// TAKE OVER CONVERSATION
// =========================================================

// =========================================================
// EDIT INDIVIDUAL MESSAGE
// PUT /api/conversations/:id/messages/:messageId
// =========================================================

router.put("/:id/messages/:messageId", async (req, res) => {
  try {
    console.log("BODY RECEIVED:", req.body);
    console.log("MESSAGE RECEIVED:", req.body?.message);

    const message = req.body?.message;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
      success: false,
      message: "Message cannot be empty",
    });
  }
    const { id, messageId } = req.params;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty",
      });
    }

    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const existingMessage = conversation.messages.id(messageId);

    if (!existingMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    existingMessage.message = message.trim();

    await conversation.save();

    return res.status(200).json({
      success: true,
      message: "Message updated successfully",
      data: existingMessage,
    });
  } catch (error) {
    console.error("EDIT MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// DELETE INDIVIDUAL MESSAGE
// DELETE /api/conversations/:id/messages/:messageId
// =========================================================

router.delete("/:id/messages/:messageId", async (req, res) => {
  try {
    const { id, messageId } = req.params;

    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const existingMessage = conversation.messages.id(messageId);

    if (!existingMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    existingMessage.deleteOne();

    await conversation.save();

    return res.status(200).json({
      success: true,
      message: "Message deleted successfully",
    });
  } catch (error) {
    console.error("DELETE MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


router.put("/:id/take-over", async (req, res) => {
  try {

    const conversation =
      await Conversation.findById(
        req.params.id
      );

    if (!conversation) {

      return res.status(404).json({
        success: false,
        message:
          "Conversation not found",
      });
    }


    conversation.handledBy = "Human";

    conversation.status = "In Progress";


    await conversation.save();


    res.status(200).json({
      success: true,
      message:
        "Conversation taken over by human agent",
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Take Over Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// RESOLVE CONVERSATION
// =========================================================
//
// Admin clicks:
// "Resolved"
//
// Status → Completed
//
// =========================================================

router.put("/:id/resolve", async (req, res) => {
  try {

    const conversation =
      await Conversation.findById(
        req.params.id
      );

    if (!conversation) {

      return res.status(404).json({
        success: false,
        message:
          "Conversation not found",
      });
    }


    conversation.status = "Completed";


    await conversation.save();


    res.status(200).json({
      success: true,
      message:
        "Conversation resolved successfully",
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Resolve Conversation Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// BLOCK CONVERSATION
// =========================================================
//
// Admin clicks:
// "Block"
//
// Status → Blocked
//
// =========================================================

router.put("/:id/block", async (req, res) => {
  try {

    const conversation =
      await Conversation.findById(
        req.params.id
      );

    if (!conversation) {

      return res.status(404).json({
        success: false,
        message:
          "Conversation not found",
      });
    }


    conversation.status = "Blocked";


    await conversation.save();


    res.status(200).json({
      success: true,
      message:
        "Conversation blocked successfully",
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Block Conversation Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// UPDATE CONVERSATION
// =========================================================
//
// Can update:
// status
// intent
// handledBy
//
// =========================================================

router.put("/:id", async (req, res) => {
  try {

    const {
      status,
      intent,
      handledBy,
    } = req.body;


    const updateData = {};


    if (status !== undefined) {
      updateData.status = status;
    }

    if (intent !== undefined) {
      updateData.intent = intent;
    }

    if (handledBy !== undefined) {
      updateData.handledBy = handledBy;
    }


    const conversation =
      await Conversation.findByIdAndUpdate(
        req.params.id,
        updateData,
        {
          new: true,
          runValidators: true,
        }
      );


    if (!conversation) {

      return res.status(404).json({
        success: false,
        message:
          "Conversation not found",
      });
    }


    res.status(200).json({
      success: true,
      data: conversation,
    });

  } catch (error) {

    console.error(
      "Conversation UPDATE Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// EDIT INDIVIDUAL MESSAGE
// =========================================================

router.put("/:id/messages/:messageId", async (req, res) => {
  try {
    const message = req.body?.message;

console.log("EDIT MESSAGE REQUEST");
console.log("Content-Type:", req.headers["content-type"]);
console.log("Request Body:", req.body);

if (typeof message !== "string" || !message.trim()) {
  return res.status(400).json({
    success: false,
    message: "Please provide a valid message",
  });
}
    const { id, messageId } = req.params;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty",
      });
    }

    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const targetMessage = conversation.messages.id(messageId);

    if (!targetMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    // Only admin/agent messages can be edited
    if (targetMessage.sender !== "agent") {
      return res.status(403).json({
        success: false,
        message: "Only admin messages can be edited",
      });
    }

    targetMessage.message = message.trim();
    targetMessage.isEdited = true;
    targetMessage.editedAt = new Date();

    await conversation.save();

    return res.status(200).json({
      success: true,
      message: "Message updated successfully",
      data: targetMessage,
    });

  } catch (error) {
    console.error("EDIT MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


// =========================================================
// DELETE INDIVIDUAL MESSAGE
// =========================================================

router.delete("/:id/messages/:messageId", async (req, res) => {
  try {
    const { id, messageId } = req.params;

    const conversation = await Conversation.findById(id);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const targetMessage = conversation.messages.id(messageId);

    if (!targetMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    conversation.messages.pull({ _id: messageId });

    await conversation.save();

    return res.status(200).json({
      success: true,
      message: "Message deleted successfully",
    });

  } catch (error) {
    console.error("DELETE MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// =========================================================
// DELETE CONVERSATION
// =========================================================


router.delete("/:id", async (req, res) => {
  try {

    const conversation =
      await Conversation.findByIdAndDelete(
        req.params.id
      );


    if (!conversation) {

      return res.status(404).json({
        success: false,
        message:
          "Conversation not found",
      });
    }


    res.status(200).json({
      success: true,
      message:
        "Conversation deleted successfully",
    });

  } catch (error) {

    console.error(
      "Conversation DELETE Error:",
      error
    );

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});


module.exports = router;