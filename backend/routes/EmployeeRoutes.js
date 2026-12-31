const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Employee = require("../models/Employee");
const User = require("../models/User");
const { DEFAULT_DEPARTMENT } = require("../config/departments");
const { generatePermanentEmployeeId } = require("../utils/employeeId");

// =====================================================
// CREATE EMPLOYEE
// =====================================================

router.post("/", async (req, res) => {
    try {
        const {
            employeeName,
            name,
            employeeRole,
            role,
            contact,
            phone,
            email,
            location,
            joinDate,
            notes,
            department,
            employeeDepartment,
            status,
            sme,
        } = req.body;

        const resolvedName = (employeeName || name || "").trim();
        const resolvedEmail = (email || "").trim().toLowerCase();
        const resolvedRole = (employeeRole || role || "Employee").trim();
        const resolvedContact = (contact || phone || "").trim();
        const resolvedDepartment = (
            department ||
            employeeDepartment ||
            DEFAULT_DEPARTMENT
        ).trim();

        const resolvedStatus = status || "Active";

        if (!resolvedName || !resolvedEmail || !resolvedContact) {
            return res.status(400).json({
                success: false,
                message: "Employee name, email and contact are required.",
            });
        }

        const existingEmployee = await Employee.findOne({
            email: resolvedEmail,
        });

        if (existingEmployee) {
            return res.status(409).json({
                success: false,
                message: "An employee with this email already exists.",
                data: existingEmployee,
            });
        }

        let assignedEmpId = String(req.body.empId || "").trim();

        if (assignedEmpId) {
            const existingId = await Employee.findOne({
                empId: assignedEmpId,
            });

            if (existingId) {
                return res.status(409).json({
                    success: false,
                    message: "This Employee ID is already assigned.",
                });
            }
        } else {
            assignedEmpId = await generatePermanentEmployeeId();
        }

        const employee = await Employee.create({
            employeeName: resolvedName,
            employeeRole: resolvedRole,
            contact: resolvedContact,
            email: resolvedEmail,
            location: location || "",
            joinDate: joinDate ? new Date(joinDate) : new Date(),
            notes: notes || "",
            department: resolvedDepartment,
            status: resolvedStatus,
            empId: assignedEmpId,
            sme: !!sme,
            tasks: [],
        });

        // Sync Employee ID with linked User
        await User.findOneAndUpdate(
            { email: resolvedEmail },
            {
                $set: {
                    "profile.empId": assignedEmpId,
                },
            }
        );

        return res.status(201).json({
            success: true,
            message: "Employee created successfully.",
            data: employee,
        });

    } catch (error) {
        console.error("Create employee error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to create employee.",
        });
    }
});

// =====================================================
// DELETE MULTIPLE EMPLOYEES
// =====================================================

router.post("/bulk-delete", async (req, res) => {
    try {
        const ids = Array.isArray(req.body?.ids)
            ? [
                ...new Set(
                    req.body.ids
                        .map((id) => String(id).trim())
                        .filter(Boolean)
                ),
            ]
            : [];

        const emails = Array.isArray(req.body?.emails)
            ? [
                ...new Set(
                    req.body.emails
                        .map((email) => String(email).trim().toLowerCase())
                        .filter(Boolean)
                ),
            ]
            : [];

        const objectIds = ids.filter((id) =>
            mongoose.Types.ObjectId.isValid(id)
        );

        if (!ids.length && !emails.length) {
            return res.status(400).json({
                success: false,
                message: "At least one employee ID or email is required.",
            });
        }

        const employeeFilters = [];

        if (objectIds.length) {
            employeeFilters.push({
                _id: { $in: objectIds },
            });
        }

        if (ids.length) {
            employeeFilters.push({
                empId: { $in: ids },
            });
        }

        if (emails.length) {
            employeeFilters.push({
                email: { $in: emails },
            });
        }

        const userFilters = [];

        if (objectIds.length) {
            userFilters.push({
                _id: { $in: objectIds },
            });
        }

        if (ids.length) {
            userFilters.push({
                "profile.empId": { $in: ids },
            });
        }

        if (emails.length) {
            userFilters.push({
                email: { $in: emails },
            });
        }

        const [employeeResult, userResult] = await Promise.all([
            Employee.deleteMany({
                $or: employeeFilters,
            }),
            User.deleteMany({
                $or: userFilters,
            }),
        ]);

        const deletedCount =
            employeeResult.deletedCount + userResult.deletedCount;

        if (!deletedCount) {
            return res.status(404).json({
                success: false,
                message: "No matching employees were found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Selected employees deleted successfully.",
            deletedCount,
        });

    } catch (error) {
        console.error("Bulk delete employees error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to delete selected employees.",
        });
    }
});

// =====================================================
// GET ALL EMPLOYEES
// =====================================================

router.get("/", async (req, res) => {
    try {
        const employees = await Employee.find()
            .sort({ createdAt: -1 })
            .populate("tasks");

        for (const employee of employees) {
            if (!employee.empId) {
                employee.empId = await generatePermanentEmployeeId();
                await employee.save();

                await User.findOneAndUpdate(
                    {
                        email: employee.email.toLowerCase(),
                    },
                    {
                        $set: {
                            "profile.empId": employee.empId,
                        },
                    }
                );
            }
        }

        return res.json(employees);

    } catch (error) {
        console.error("Get all employees error:", error);

        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
});

// =====================================================
// GET SINGLE EMPLOYEE BY ID, EMAIL OR EMPLOYEE ID
// =====================================================

router.get("/:id", async (req, res) => {
    try {
        const id = String(req.params.id || "").trim();

        const isObjectId = mongoose.Types.ObjectId.isValid(id);

        // Search Employee collection
        const employeeFilters = [];

        if (isObjectId) {
            employeeFilters.push({ _id: id });
        }

        employeeFilters.push(
            { email: id.toLowerCase() },
            { empId: id }
        );

        let employee = await Employee.findOne({
            $or: employeeFilters,
        }).populate("tasks");

        // Search User collection if Employee was not found
        if (!employee) {
            const userFilters = [];

            if (isObjectId) {
                userFilters.push({ _id: id });
            }

            userFilters.push(
                { email: id.toLowerCase() },
                { "profile.empId": id }
            );

            const userDoc = await User.findOne({
                $or: userFilters,
            }).select("-password");

            if (userDoc) {
                const user = userDoc.toObject();

                employee = {
                    ...user,
                    id: user._id,
                    _id: user._id,
                    employeeName: user.name || "",
                    employeeRole: user.profile?.designation || user.role || "Employee",
                    contact: user.phone || user.profile?.phone || "",
                    email: user.email,
                    department: user.department || user.profile?.department || "",
                    location: user.profile?.workLocation || "",
                    joinDate: user.profile?.joiningDate || null,
                    salary: user.salary || user.profile?.salary || {},
                    profile: {
                        ...(user.profile || {}),
                        salary: user.salary || user.profile?.salary || {},
                    },
                };
            }
        } else {
            // Merge linked User information with Employee information
            const employeeObject = employee.toObject();

            const userDoc = await User.findOne({
                email: employee.email.toLowerCase(),
            }).select("-password");

            if (userDoc) {
                const user = userDoc.toObject();

                const mergedSalary = {
                    ...(employeeObject.salary || {}),
                    ...(user.salary || {}),
                    ...(employeeObject.profile?.salary || {}),
                    ...(user.profile?.salary || {}),
                };

                const mergedProfile = {
                    ...(user.profile || {}),
                    ...(employeeObject.profile || {}),
                };

                employee = {
                    ...employeeObject,
                    salary: mergedSalary,
                    bankDetails:
                        employeeObject.bankDetails ||
                        user.profile?.bankDetails ||
                        {},
                    profile: {
                        ...mergedProfile,
                        bankDetails: {
                            ...(user.profile?.bankDetails || {}),
                            ...(employeeObject.profile?.bankDetails || {}),
                        },
                        salary: mergedSalary,
                    },
                };
            } else {
                employee = employeeObject;
            }
        }

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found.",
            });
        }

        return res.status(200).json({
            success: true,
            data: employee,
        });

    } catch (error) {
        console.error("Get single employee error:", error);

        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
});

// =====================================================
// UPDATE EMPLOYEE SALARY
// =====================================================

router.put(
    "/:id/salary",
    require("../controllers/authController").updateUserSalary
);

// =====================================================
// UPDATE EMPLOYEE AND LINKED USER
// =====================================================

router.put("/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();

    console.log("EMPLOYEE UPDATE ROUTE HIT:", id);

    try {
        const body = req.body || {};

        const incomingProfile =
            body.profile && typeof body.profile === "object"
                ? { ...body.profile }
                : {};

        const pick = (...values) =>
            values.find((value) => value !== undefined);

        const isObjectId = mongoose.Types.ObjectId.isValid(id);

        // -------------------------------------------------
        // 1. FIND EMPLOYEE
        // -------------------------------------------------

        const employeeFilters = [];

        if (isObjectId) {
            employeeFilters.push({ _id: id });
        }

        employeeFilters.push(
            { email: id.toLowerCase() },
            { empId: id }
        );

        let employee = await Employee.findOne({
            $or: employeeFilters,
        });

        // -------------------------------------------------
        // 2. FIND LINKED USER
        // -------------------------------------------------

        let user = null;

        if (isObjectId) {
            user = await User.findById(id);
        }

        if (!user) {
            const userFilters = [];

            if (isObjectId) {
                userFilters.push({ _id: id });
            }

            userFilters.push(
                { email: id.toLowerCase() },
                { "profile.empId": id }
            );

            user = await User.findOne({
                $or: userFilters,
            });
        }

        // Search User using Employee email
        if (!user && employee?.email) {
            user = await User.findOne({
                email: employee.email.toLowerCase(),
            });
        }

        // Search Employee using User email
        if (!employee && user?.email) {
            employee = await Employee.findOne({
                email: user.email.toLowerCase(),
            });
        }

        console.log("Employee/User lookup result:", {
            requestedId: id,
            employeeFound: Boolean(employee),
            employeeDocumentId: employee?._id || null,
            userFound: Boolean(user),
            userDocumentId: user?._id || null,
        });

        // Neither record exists
        if (!employee && !user) {
            return res.status(404).json({
                success: false,
                message: "Employee and linked User record not found.",
                data: null,
            });
        }

        // -------------------------------------------------
        // 3. RESOLVE FORM VALUES
        // -------------------------------------------------

        const employeeName = pick(
            body.employeeName,
            body.name
        );

        const bodyRole = body.role;

        const isAccountRole =
            bodyRole !== undefined &&
            ["admin", "employee"].includes(
                String(bodyRole).trim().toLowerCase()
            );

        const employeeRole = pick(
            body.employeeRole,
            incomingProfile.designation,
            isAccountRole ? undefined : bodyRole
        );

        const department = pick(
            body.department,
            body.employeeDepartment,
            incomingProfile.department
        );

        const contact = pick(
            body.contact,
            body.phone,
            incomingProfile.phone
        );

        const email = pick(body.email);

        const location = pick(
            body.location,
            body.workLocation,
            incomingProfile.workLocation
        );

        const joinDate = pick(body.joinDate);

        const dob = pick(
            body.dob,
            incomingProfile.dob
        );

        const gender = pick(
            body.gender,
            incomingProfile.gender
        );

        const emergencyNo = pick(
            body.emergencyNo,
            incomingProfile.emergencyNo
        );

        const address = pick(
            body.address,
            incomingProfile.address
        );

        const notes = pick(
            body.notes,
            body.description,
            incomingProfile.description
        );

        // -------------------------------------------------
        // 4. PREPARE EMPLOYEE UPDATE
        // -------------------------------------------------

        const employeeUpdate = {};

        if (employeeName !== undefined) {
            employeeUpdate.employeeName = employeeName;
        }

        if (employeeRole !== undefined) {
            employeeUpdate.employeeRole = employeeRole;
        }

        if (department !== undefined) {
            employeeUpdate.department = department;
        }

        if (contact !== undefined) {
            employeeUpdate.contact = contact;
        }

        if (email !== undefined) {
            employeeUpdate.email = String(email).trim().toLowerCase();
        }

        if (location !== undefined) {
            employeeUpdate.location = location;
        }

        if (joinDate !== undefined) {
            employeeUpdate.joinDate = joinDate || null;
        }

        if (notes !== undefined) {
            employeeUpdate.notes = notes;
        }

        if (body.status !== undefined) {
            employeeUpdate.status = body.status;
        }

        if (body.sme !== undefined) {
            employeeUpdate.sme = body.sme;
        }

        if (body.salary !== undefined) {
            employeeUpdate.salary = body.salary;
        }

        // Preserve existing Employee profile fields
        const employeeProfile = {
            ...(employee?.profile || {}),
            ...incomingProfile,
        };

        // Employee ID must not be changed
        delete employeeProfile.empId;
        delete employeeProfile.employeeId;

        const personalProfileFields = {
            dob: dob === "" ? null : dob,
            gender,
            emergencyNo,
            address,
            phone: contact,
            department,
            workLocation: location,
            description: notes,
        };

        Object.entries(personalProfileFields).forEach(([key, value]) => {
            if (value !== undefined) {
                employeeProfile[key] = value;
            }
        });

        // -------------------------------------------------
        // 5. PREPARE BANK DETAILS
        // -------------------------------------------------

        const bankDetailsProvided =
            body.bankDetails !== undefined ||
            incomingProfile.bankDetails !== undefined;

        let mergedBankDetails = null;

        if (bankDetailsProvided) {
            const existingBankDetails = {
                ...(employee?.bankDetails || {}),
                ...(employee?.profile?.bankDetails || {}),
            };

            const formBankDetails = {
                ...(incomingProfile.bankDetails || {}),
                ...(body.bankDetails || {}),
            };

            mergedBankDetails = {
                ...existingBankDetails,
                ...formBankDetails,
            };

            employeeUpdate.bankDetails = mergedBankDetails;
            employeeProfile.bankDetails = mergedBankDetails;
        }

        const profileHasUpdates =
            Object.keys(incomingProfile).length > 0 ||
            dob !== undefined ||
            gender !== undefined ||
            emergencyNo !== undefined ||
            address !== undefined ||
            contact !== undefined ||
            department !== undefined ||
            location !== undefined ||
            notes !== undefined ||
            bankDetailsProvided;

        if (profileHasUpdates) {
            employeeUpdate.profile = employeeProfile;
        }

        // -------------------------------------------------
        // 6. SAVE EMPLOYEE DOCUMENT
        // -------------------------------------------------

        let updatedEmployee = employee;

        if (employee && Object.keys(employeeUpdate).length > 0) {
            updatedEmployee = await Employee.findByIdAndUpdate(
                employee._id,
                {
                    $set: employeeUpdate,
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                }
            );

            if (!updatedEmployee) {
                throw new Error("Employee document update failed.");
            }
        }

        // -------------------------------------------------
        // 7. PREPARE LINKED USER UPDATE
        // -------------------------------------------------

        const userUpdate = {};

        if (employeeName !== undefined) {
            userUpdate.name = employeeName;
        }

        if (email !== undefined) {
            userUpdate.email = String(email).trim().toLowerCase();
        }

        if (contact !== undefined) {
            userUpdate.phone = contact;
            userUpdate["profile.phone"] = contact;
        }

        if (department !== undefined) {
            userUpdate.department = department;
            userUpdate["profile.department"] = department;
        }

        if (employeeRole !== undefined) {
            userUpdate["profile.designation"] = employeeRole;
        }

        if (location !== undefined) {
            userUpdate["profile.workLocation"] = location;
        }

        if (notes !== undefined) {
            userUpdate["profile.description"] = notes;
        }

        if (dob !== undefined) {
            userUpdate["profile.dob"] = dob || null;
        }

        if (gender !== undefined) {
            const normalizedGender = String(gender)
                .trim()
                .toLowerCase();

            userUpdate["profile.gender"] =
                normalizedGender === "other"
                    ? "others"
                    : ["male", "female", "others", ""].includes(
                        normalizedGender
                    )
                        ? normalizedGender
                        : "";
        }

        if (emergencyNo !== undefined) {
            userUpdate["profile.emergencyNo"] = emergencyNo;
        }

        if (address !== undefined) {
            userUpdate["profile.address"] = address;
        }

        if (joinDate !== undefined) {
            userUpdate["profile.joiningDate"] = joinDate || null;
        }

        // User role only accepts Admin or Employee
        if (isAccountRole) {
            userUpdate.role =
                String(bodyRole).trim().toLowerCase() === "admin"
                    ? "Admin"
                    : "Employee";
        }

        // User status only accepts Active or Suspended
        if (["Active", "Suspended"].includes(body.status)) {
            userUpdate.status = body.status;
        }

        // Sync bank details
        if (bankDetailsProvided) {
            userUpdate["profile.bankDetails"] = {
                ...(user?.profile?.bankDetails || {}),
                ...(mergedBankDetails || {}),
            };
        }

        const salary = pick(
            body.salary,
            incomingProfile.salary
        );

        if (salary !== undefined) {
            userUpdate.salary = salary;
            userUpdate["profile.salary"] = salary;
        }

        // -------------------------------------------------
        // 8. SAVE LINKED USER DOCUMENT
        // -------------------------------------------------

        let updatedUser = user;

        if (user && Object.keys(userUpdate).length > 0) {
            updatedUser = await User.findByIdAndUpdate(
                user._id,
                {
                    $set: userUpdate,
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                }
            );

            if (!updatedUser) {
                throw new Error("Linked User document update failed.");
            }
        }

        // -------------------------------------------------
        // 9. RETURN RESPONSE
        // -------------------------------------------------

        return res.status(200).json({
            success: true,
            message: "Employee details updated successfully.",
            data: updatedEmployee || updatedUser,
            employee: updatedEmployee,
            user: updatedUser,
        });

    } catch (error) {
        console.error("Employee update error:", error);

        const statusCode =
            error.name === "ValidationError" ||
            error.name === "CastError"
                ? 400
                : 500;

        return res.status(statusCode).json({
            success: false,
            message: error.message || "Failed to update employee.",
            data: null,
        });
    }
});

// =====================================================
// DELETE EMPLOYEE
// =====================================================

router.delete("/:id", async (req, res) => {
    try {
        const id = String(req.params.id || "").trim();

        let deleted = null;

        if (mongoose.Types.ObjectId.isValid(id)) {
            deleted = await Employee.findByIdAndDelete(id);
        }

        if (!deleted) {
            deleted = await Employee.findOneAndDelete({
                $or: [
                    { email: id.toLowerCase() },
                    { empId: id },
                ],
            });
        }

        // Also remove linked User
        const userFilters = [];

        if (mongoose.Types.ObjectId.isValid(id)) {
            userFilters.push({ _id: id });
        }

        userFilters.push(
            { email: deleted?.email?.toLowerCase() || id.toLowerCase() },
            { "profile.empId": id }
        );

        const deletedUser = await User.findOneAndDelete({
            $or: userFilters,
        });

        if (!deleted && !deletedUser) {
            return res.status(404).json({
                success: false,
                message: "Employee not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Employee deleted successfully.",
        });

    } catch (error) {
        console.error("Delete employee error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to delete employee.",
        });
    }
});

module.exports = router;