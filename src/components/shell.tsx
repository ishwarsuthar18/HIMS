"use client";
import Link from "next/link";
import { Footer } from "./footer";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "next-auth/react";
import {
  Cross,
  Eye,
  LayoutDashboard,
  Users,
  CalendarDays,
  Stethoscope,
  ClipboardList,
  BedDouble,
  Receipt,
  LogOut,
  Menu,
  FileCheck,
  ChartNoAxesCombined,
  Settings,
  HeartPulse,
} from "lucide-react";
import { can, type Permission } from "@/lib/domain";
import type { Actor } from "@/server/auth";
const links: [string, string, Permission, typeof Users][] = [
  ["dashboard", "Overview", "dashboard", LayoutDashboard],
  ["patients", "Patients", "patients", Users],
  ["appointments", "Appointments", "appointments", CalendarDays],
  ["doctors", "Doctors", "doctors", Stethoscope],
  ["consultations", "Consultations", "consultations", ClipboardList],
  ["admissions", "Admissions", "admissions", HeartPulse],
  ["beds", "Ward & beds", "beds", BedDouble],
  ["billing", "Billing", "billing", Receipt],
  ["discharge", "Discharge", "discharge", FileCheck],
  ["reports", "Reports", "reports", ChartNoAxesCombined],
  ["settings", "Administration", "settings", Settings],
];
export function Shell({
  user,
  children,
}: {
  user: Actor;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <Link href="/dashboard" className="brand">
          <Cross size={26} />
          WardDesk
        </Link>
        <div
          className="eyebrow"
          style={{ margin: "0 12px 14px", color: "#85979c" }}
        >
          Hospital workspace
        </div>
        <nav>
          {links
            .filter(([, , permission]) => can(user.role, permission))
            .map(([href, label, , Icon]) => (
              <Link
                key={href}
                title={label}
                aria-label={label}
                href={`/${href}`}
                onClick={() => setOpen(false)}
                className={path.startsWith(`/${href}`) ? "active" : ""}
              >
                <Icon size={18} />
                {label}
              </Link>
            ))}
        </nav>
        <div className="sidebar-foot">
          <strong>WardDesk Demo Hospital</strong>
          <br />
          Fictional data · Asia/Kolkata
          <br />
          <button
            className="secondary mobile-menu"
            onClick={() => setOpen(false)}
          >
            Close menu
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="actions">
            <button
              className="secondary desktop-menu"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCollapsed(!collapsed)}
            >
              <Menu size={18} />
            </button>
            <button
              className="secondary mobile-menu"
              aria-label="Open navigation"
              onClick={() => setOpen(!open)}
            >
              <Menu size={18} />
            </button>
            <span className="hospital-name">
              Hospital operations{" "}
              <span className="muted">
                /{" "}
                {links.find(([href]) => path.startsWith(`/${href}`))?.[1] ??
                  "Workspace"}
              </span>
            </span>
          </div>
          <div className="topbar-right">
            <div>
              <strong>{user.name}</strong>
              <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                {user.role === "GUEST" ? "Demo visitor" : user.role}
              </div>
            </div>
            <button
              className="secondary"
              aria-label="Sign out"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>
        {user.role === "GUEST" && (
          <div className="guest-banner no-print">
            <Eye size={16} aria-hidden="true" />
            <strong>Read-only demo</strong>
            <span>All records are fictional.</span>
          </div>
        )}
        <main>{children}</main>
        <Footer />
      </div>
    </div>
  );
}
