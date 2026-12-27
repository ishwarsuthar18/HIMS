import { notFound } from "next/navigation";
import { currentUser } from "@/server/auth";
import { can, type Permission } from "@/lib/domain";
import { Dashboard } from "@/features/dashboard";
import { Patients } from "@/features/patients";
import { Appointments } from "@/features/appointments";
import { Consultations } from "@/features/consultations";
import { Admissions } from "@/features/admissions";
import { Beds } from "@/features/beds";
import { Billing } from "@/features/billing";
import { Discharges } from "@/features/discharge";
import { Doctors } from "@/features/doctors";
import { Settings } from "@/features/settings";
import { Reports } from "@/features/reports";
export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await currentUser();
  if (!user) return null;
  const { section } = await params;
  const query = await searchParams;
  const sections = [
    "dashboard",
    "patients",
    "appointments",
    "consultations",
    "admissions",
    "beds",
    "billing",
    "discharge",
    "doctors",
    "settings",
    "reports",
  ];
  if (!sections.includes(section)) notFound();
  if (!can(user.role, section as Permission))
    return (
      <div className="panel">
        <h1>Access restricted</h1>
        <p>Your role does not have access to this workspace.</p>
      </div>
    );
  switch (section) {
    case "dashboard":
      return <Dashboard role={user.role} />;
    case "patients":
      return <Patients role={user.role} />;
    case "appointments":
      return <Appointments role={user.role} patientId={query.patientId} />;
    case "consultations":
      return (
        <Consultations role={user.role} appointmentId={query.appointmentId} />
      );
    case "admissions":
      return (
        <Admissions
          role={user.role}
          patientId={query.patientId}
          consultationId={query.consultationId}
        />
      );
    case "beds":
      return <Beds role={user.role} />;
    case "billing":
      return (
        <Billing
          role={user.role}
          patientId={query.patientId}
          admissionId={query.admissionId}
        />
      );
    case "discharge":
      return <Discharges role={user.role} admissionId={query.admissionId} />;
    case "doctors":
      return <Doctors role={user.role} />;
    case "settings":
      return <Settings />;
    case "reports":
      return <Reports role={user.role} />;
  }
}
