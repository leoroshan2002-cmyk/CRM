
from app.services.whatsapp_service import get_whatsapp_service


class EmployeeMenuService:

    MODULES = [
        {"id": "module_tasks", "title": "Tasks", "description": "Assigned and pending tasks"},
        {"id": "module_followups", "title": "Follow-ups", "description": "Upcoming follow-ups"},
        {"id": "module_projects", "title": "Projects", "description": "Your assigned projects"},
        {"id": "module_attendance", "title": "Attendance", "description": "Attendance and working hours"},
        {"id": "module_meetings", "title": "Meetings", "description": "Upcoming meeting schedules"},
        {"id": "module_leave", "title": "Leave", "description": "Leave balance and applications"},
        {"id": "module_payroll", "title": "Payroll", "description": "Salary and payslip details"},
        {"id": "module_leads","title": "My Leads","description": "View your assigned leads"},
    ]

    SUBMENUS = {
        "module_tasks": [
            {"id": "tasks_assigned", "title": "My Tasks", "description": "View assigned tasks"},
            {"id": "tasks_pending", "title": "Pending Tasks", "description": "Tasks yet to complete"},
            {"id": "tasks_completed", "title": "Completed Tasks", "description": "View completed tasks"},
        ],
        "module_followups": [
            {"id": "followups_upcoming", "title": "Upcoming", "description": "Upcoming follow-ups"},
            {"id": "followups_pending", "title": "Pending", "description": "Pending follow-ups"},
        ],
        "module_projects": [
            {"id": "projects_assigned", "title": "My Projects", "description": "View assigned projects"},
            {"id": "projects_status", "title": "Project Status", "description": "Check project progress"},
        ],
        "module_attendance": [
            {"id": "attendance_today", "title": "Today's Attendance", "description": "View today's attendance"},
            {"id": "attendance_history", "title": "Attendance History", "description": "View previous records"},
        ],
        "module_meetings": [
            {"id": "meetings_upcoming", "title": "Upcoming Meetings", "description": "View scheduled meetings"},
            {"id": "meetings_history", "title": "Meeting History", "description": "Previous meetings"},
        ],
        "module_leave": [
            {"id": "leave_balance", "title": "Leave Balance", "description": "Check available leave"},
            {"id": "leave_apply", "title": "Apply Leave", "description": "Start a leave application"},
            {"id": "leave_status", "title": "Leave Status", "description": "Check application status"},
        ],
        "module_payroll": [
            {"id": "payroll_salary", "title": "Salary Details", "description": "View salary information"},
            {"id": "payroll_payslip", "title": "Payslip", "description": "Ask about your payslip"},
        ],
        "module_leads": [
            {"id": "leads_assigned", "title": "My Assigned Leads", "description": "View leads assigned to you"}
],
        
    }

    @staticmethod
    async def send_welcome_menu(phone_number: str, employee_name: str):
        whatsapp = get_whatsapp_service()

        body = (
            f"Hello, {employee_name}! 👋\n\n"
            "Welcome to Pearls IT Hub Employee Assistant.\n\n"
            "Please select a module to continue."
        )

        return await whatsapp.send_list_message(
            phone_number=phone_number,
            header="Pearls IT Hub Assistant",
            body=body,
            button_text="View Services",
            section_title="Employee Services",
            rows=EmployeeMenuService.MODULES,
            footer="Your personal employee assistant",
        )

    @staticmethod
    async def send_module_menu(phone_number: str, module_id: str):
        module = next(
            (item for item in EmployeeMenuService.MODULES
             if item["id"] == module_id),
            None,
        )

        rows = EmployeeMenuService.SUBMENUS.get(module_id)

        if not module or not rows:
            raise ValueError(f"Unknown employee module: {module_id}")

        whatsapp = get_whatsapp_service()

        return await whatsapp.send_list_message(
            phone_number=phone_number,
            header=module["title"],
            body=f"Choose an option from {module['title']}.",
            button_text="View Options",
            section_title=module["title"],
            rows=rows,
            footer="Pearls IT Hub Employee Assistant",
        )


employee_menu_service = EmployeeMenuService()
