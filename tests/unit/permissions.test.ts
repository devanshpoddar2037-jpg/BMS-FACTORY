import { describe, expect, it } from "vitest";
import {
  canAssignTaskTo,
  canEditProductionBy,
  canLogProduction,
  canManageSettings,
  canManageTask,
  canReviewAttendanceOf,
  canWorkOnTask,
  inTeam,
} from "@/lib/permissions";

const admin = { id: 1, role: "admin" as const };
const sup = { id: 2, role: "supervisor" as const };
const otherSup = { id: 6, role: "supervisor" as const };
const worker = { id: 3, role: "worker" as const, canLogProduction: true };
const noProdWorker = { id: 5, role: "worker" as const, canLogProduction: false };
const w3 = { id: 3, supervisorId: 2 }; // reports to sup
const w4 = { id: 4, supervisorId: 6 }; // reports to otherSup
const supSubject = { id: 2, supervisorId: 1 };

describe("team membership", () => {
  it("admin sees everyone, supervisor sees self + reports, worker only self", () => {
    expect(inTeam(admin, w4)).toBe(true);
    expect(inTeam(sup, w3)).toBe(true);
    expect(inTeam(sup, w4)).toBe(false);
    expect(inTeam(sup, supSubject)).toBe(true);
    expect(inTeam(worker, w3)).toBe(true);
    expect(inTeam(worker, w4)).toBe(false);
  });
});

describe("tasks", () => {
  it("only managers assign, and only within their team", () => {
    expect(canAssignTaskTo(admin, w4)).toBe(true);
    expect(canAssignTaskTo(sup, w3)).toBe(true);
    expect(canAssignTaskTo(sup, w4)).toBe(false);
    expect(canAssignTaskTo(worker, w3)).toBe(false);
  });
  it("workers can work on their own tasks only", () => {
    expect(canWorkOnTask(worker, { createdBy: 2 }, w3)).toBe(true);
    expect(canWorkOnTask(worker, { createdBy: 2 }, w4)).toBe(false);
    expect(canWorkOnTask(otherSup, { createdBy: 2 }, w3)).toBe(false);
    // the creator can always follow up
    expect(canWorkOnTask(otherSup, { createdBy: 6 }, w3)).toBe(true);
  });
  it("workers can never edit/delete tasks", () => {
    expect(canManageTask(worker, { createdBy: 3 }, w3)).toBe(false);
    expect(canManageTask(sup, { createdBy: 1 }, w3)).toBe(true);
    expect(canManageTask(sup, { createdBy: 1 }, supSubject)).toBe(false); // a task the admin gave the supervisor
    expect(canManageTask(admin, { createdBy: 2 }, w4)).toBe(true);
  });
});

describe("attendance review", () => {
  it("supervisors review direct reports but not themselves", () => {
    expect(canReviewAttendanceOf(sup, w3)).toBe(true);
    expect(canReviewAttendanceOf(sup, supSubject)).toBe(false);
    expect(canReviewAttendanceOf(sup, w4)).toBe(false);
    expect(canReviewAttendanceOf(admin, supSubject)).toBe(true);
    expect(canReviewAttendanceOf(worker, w3)).toBe(false);
  });
});

describe("production & settings", () => {
  it("respects the per-person production flag", () => {
    expect(canLogProduction(worker)).toBe(true);
    expect(canLogProduction(noProdWorker)).toBe(false);
    expect(canLogProduction(sup)).toBe(true);
  });
  it("edits are for managers within team", () => {
    expect(canEditProductionBy(sup, w3)).toBe(true);
    expect(canEditProductionBy(sup, w4)).toBe(false);
    expect(canEditProductionBy(worker, w3)).toBe(false);
  });
  it("settings are admin-only", () => {
    expect(canManageSettings(admin)).toBe(true);
    expect(canManageSettings(sup)).toBe(false);
  });
});
