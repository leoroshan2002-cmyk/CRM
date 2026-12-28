
import React, { useEffect, useState } from "react";
import { Outlet, Navigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import EmployeeSidebar from "../pages/employee/EmployeeSidebar";
import AdminSidebar from "../components/sidebar";
import { socket } from "../config/socket";
import NotificationDrawer from "../components/NotificationDrawer";
import {
  canAccessEmployeePath,
  getUserDepartment,
  isHRDepartment,
} from "../data/departmentModuleAccess";

export default function EmployeeLayout() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  const department = getUserDepartment(user);

  const normalizedRole = String(user?.role || "")
    .trim()
    .toLowerCase();

  const normalizedDepartment = String(department || "")
    .trim()
    .toLowerCase();

  const isHrEmployee =
    !isAdmin &&
    normalizedRole === "employee" &&
    isHRDepartment(department);

  // Socket notification listener
  useEffect(() => {
    if (!socket) return;

    if (!socket.connected) {
      socket.connect();
    }

    const handleOpenDrawer = () => {
      setIsNotificationOpen(true);
    };

    window.addEventListener(
      "open-notification-drawer",
      handleOpenDrawer
    );

    return () => {
      window.removeEventListener(
        "open-notification-drawer",
        handleOpenDrawer
      );
    };
  }, []);

  // Loading screen
  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-gray-50">
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 1 }}
          className="w-12 h-12 bg-black rounded-xl"
        />
      </div>
    );
  }

  // Login check
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Admin users should use Admin Dashboard
  if (isAdmin) {
    return <Navigate to="/" replace />;
  }

  // Full-page signing view
  const isFullPageSigner =
    location.pathname.startsWith("/employee/e-signatures/sign") ||
    location.pathname.startsWith("/employee/e-signatures/editor");

  if (isFullPageSigner) {
    return <Outlet />;
  }

  // Normalize current URL
  const normalizedPath =
    location.pathname.replace(/\/+$/, "") || "/";

  // Identify Sales employee
  const isSalesEmployee =
    normalizedRole === "employee" &&
    normalizedDepartment === "sales";

  // Sales employee can access Leads and Follow-ups
  const isSalesAllowedPage =
    isSalesEmployee &&
    (
      normalizedPath === "/employee/leads" ||
      normalizedPath.startsWith("/employee/leads/") ||
      normalizedPath === "/employee/followups" ||
      normalizedPath.startsWith("/employee/followups/")
    );

  // Employee route access validation
  if (
    !isSalesAllowedPage &&
    !canAccessEmployeePath(location.pathname, department)
  ) {
    return <Navigate to="/employee/overview" replace />;
  }

  return (
    <div className="flex min-h-screen bg-[#FBFBFA]">
      {isHrEmployee ? <AdminSidebar /> : <EmployeeSidebar />}

      <main className="flex-1 overflow-auto pt-14 lg:pt-0">
        <AnimatePresence mode="wait">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <NotificationDrawer
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
    </div>
  );
}
