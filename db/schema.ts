import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "supervisor", "worker"]);
export const priorityEnum = pgEnum("priority", ["low", "medium", "high", "urgent"]);
export const taskStatusEnum = pgEnum("task_status", ["todo", "in_progress", "blocked", "done"]);
export const frequencyEnum = pgEnum("frequency", ["daily", "weekly", "monthly"]);
export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "late",
  "absent",
  "on_leave",
]);
export const leaveStatusEnum = pgEnum("leave_status", ["pending", "approved", "rejected"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const departments = pgTable("departments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    role: roleEnum("role").notNull().default("worker"),
    departmentId: integer("department_id").references(() => departments.id, { onDelete: "set null" }),
    supervisorId: integer("supervisor_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    pinHash: text("pin_hash").notNull(),
    language: text("language").notNull().default("en"),
    canLogProduction: boolean("can_log_production").notNull().default(true),
    active: boolean("active").notNull().default(true),
    mustChangePin: boolean("must_change_pin").notNull().default(true),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    // Bumped on PIN reset / deactivation so existing sessions stop working.
    sessionVersion: integer("session_version").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_employee_id_uq").on(t.employeeId)],
);

export const shifts = pgTable("shifts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  startTime: text("start_time").notNull(), // "HH:MM" factory local time
  endTime: text("end_time").notNull(), // may be earlier than start (night shift)
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const shiftAssignments = pgTable(
  "shift_assignments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    shiftId: integer("shift_id")
      .notNull()
      .references(() => shifts.id, { onDelete: "cascade" }),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date"), // null = open-ended
    createdAt: createdAt(),
  },
  (t) => [index("shift_assignments_user_idx").on(t.userId)],
);

export const recurringTemplates = pgTable("recurring_templates", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  assignedTo: integer("assigned_to")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdBy: integer("created_by")
    .notNull()
    .references(() => users.id),
  priority: priorityEnum("priority").notNull().default("medium"),
  frequency: frequencyEnum("frequency").notNull(),
  weekdays: integer("weekdays").array(), // 0 = Sunday ... 6 = Saturday (weekly)
  monthDay: integer("month_day"), // 1..31 (monthly; clamps to last day of month)
  dueTime: text("due_time"), // "HH:MM" on the occurrence day
  startDate: date("start_date").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const tasks = pgTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    priority: priorityEnum("priority").notNull().default("medium"),
    status: taskStatusEnum("status").notNull().default("todo"),
    assignedTo: integer("assigned_to")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id),
    dueAt: timestamp("due_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    templateId: integer("template_id").references(() => recurringTemplates.id, { onDelete: "set null" }),
    occurrenceDate: date("occurrence_date"),
    overdueNotifiedAt: timestamp("overdue_notified_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("tasks_assigned_status_idx").on(t.assignedTo, t.status),
    uniqueIndex("tasks_template_occurrence_uq").on(t.templateId, t.occurrenceDate),
  ],
);

export const taskUpdates = pgTable(
  "task_updates",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    fromStatus: taskStatusEnum("from_status"),
    toStatus: taskStatusEnum("to_status"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("task_updates_task_idx").on(t.taskId)],
);

export const taskPhotos = pgTable(
  "task_photos",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    updateId: integer("update_id").references(() => taskUpdates.id, { onDelete: "set null" }),
    storagePath: text("storage_path").notNull(),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("task_photos_task_idx").on(t.taskId)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    shiftId: integer("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    status: attendanceStatusEnum("status").notNull(),
    checkInAt: timestamp("check_in_at", { withTimezone: true }),
    checkInLat: doublePrecision("check_in_lat"),
    checkInLng: doublePrecision("check_in_lng"),
    checkInDistanceM: integer("check_in_distance_m"),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    checkOutLat: doublePrecision("check_out_lat"),
    checkOutLng: doublePrecision("check_out_lng"),
    // Set when check-in happened without a GPS fix (if allowed) so a supervisor can review it.
    flagged: boolean("flagged").notNull().default(false),
    editedBy: integer("edited_by").references(() => users.id),
    editReason: text("edit_reason"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("attendance_user_date_uq").on(t.userId, t.date)],
);

export const leaveRequests = pgTable("leave_requests", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  fromDate: date("from_date").notNull(),
  toDate: date("to_date").notNull(),
  reason: text("reason"),
  status: leaveStatusEnum("status").notNull().default("pending"),
  reviewedBy: integer("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  unit: text("unit").notNull(), // L, kg, drums, units...
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const productionLogs = pgTable(
  "production_logs",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    quantity: numeric("quantity", { precision: 14, scale: 2, mode: "number" }).notNull(),
    date: date("date").notNull(),
    shiftId: integer("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    loggedBy: integer("logged_by")
      .notNull()
      .references(() => users.id),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("production_logs_date_idx").on(t.date)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Message key in messages/*.json under "notifications" + params, so it renders in the reader's language.
    type: text("type").notNull(),
    params: jsonb("params").$type<Record<string, string | number>>().notNull().default({}),
    link: text("link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt)],
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  factoryName: text("factory_name").notNull().default("BMS Hydrocarbons"),
  factoryLat: doublePrecision("factory_lat"),
  factoryLng: doublePrecision("factory_lng"),
  geofenceRadiusM: integer("geofence_radius_m").notNull().default(200),
  lateGraceMinutes: integer("late_grace_minutes").notNull().default(10),
  allowGpsFallback: boolean("allow_gps_fallback").notNull().default(true),
  weeklyOffDays: integer("weekly_off_days").array().notNull().default([0]),
  lastDailyJobDate: date("last_daily_job_date"),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  entity: text("entity").notNull(),
  entityId: integer("entity_id"),
  action: text("action").notNull(),
  details: jsonb("details").$type<Record<string, unknown>>(),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type Task = typeof tasks.$inferSelect;
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type Priority = (typeof priorityEnum.enumValues)[number];
export type Shift = typeof shifts.$inferSelect;
export type Attendance = typeof attendance.$inferSelect;
export type AttendanceStatus = (typeof attendanceStatusEnum.enumValues)[number];
export type RecurringTemplate = typeof recurringTemplates.$inferSelect;
export type Settings = typeof settings.$inferSelect;
