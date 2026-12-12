/**
 * Pure permission rules (no database access) so they can be unit tested.
 * Every server action and query calls these; the UI only uses them to hide buttons.
 */
import type { Role } from "@/db/schema";

export type Actor = { id: number; role: Role; canLogProduction?: boolean };
/** The minimum we need to know about the person a record belongs to. */
export type Subject = { id: number; supervisorId: number | null };

export const isAdmin = (a: Actor) => a.role === "admin";
export const isManager = (a: Actor) => a.role === "admin" || a.role === "supervisor";

/** Is `subject` in the actor's team (admin: everyone; supervisor: self + direct reports; worker: self)? */
export function inTeam(actor: Actor, subject: Subject): boolean {
  if (actor.role === "admin") return true;
  if (subject.id === actor.id) return true;
  return actor.role === "supervisor" && subject.supervisorId === actor.id;
}

// ---- Settings ----
export const canManageSettings = (a: Actor) => isAdmin(a);

// ---- Tasks ----
export function canAssignTaskTo(actor: Actor, assignee: Subject): boolean {
  return isManager(actor) && inTeam(actor, assignee);
}

type TaskRef = { createdBy: number };

/** View, comment, change status, add photos. */
export function canWorkOnTask(actor: Actor, task: TaskRef, assignee: Subject): boolean {
  return inTeam(actor, assignee) || task.createdBy === actor.id;
}

/** Edit title/priority/due date, reassign, delete. */
export function canManageTask(actor: Actor, task: TaskRef, assignee: Subject): boolean {
  if (!isManager(actor)) return false;
  return isAdmin(actor) || task.createdBy === actor.id || (assignee.id !== actor.id && inTeam(actor, assignee));
}

// ---- Attendance & leave ----
export const canViewAttendanceOf = (actor: Actor, subject: Subject) => inTeam(actor, subject);

/** Approve leave / correct attendance. Supervisors can't approve their own. */
export function canReviewAttendanceOf(actor: Actor, subject: Subject): boolean {
  if (isAdmin(actor)) return true;
  return actor.role === "supervisor" && subject.id !== actor.id && subject.supervisorId === actor.id;
}

// ---- Production ----
export function canLogProduction(actor: Actor): boolean {
  return isManager(actor) || actor.canLogProduction === true;
}

export function canEditProductionBy(actor: Actor, logger: Subject): boolean {
  return isManager(actor) && inTeam(actor, logger);
}

// ---- Reports ----
export const canViewDashboard = (a: Actor) => isManager(a);
export const canExport = (a: Actor) => isManager(a);
