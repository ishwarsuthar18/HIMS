import { notFound } from "next/navigation";
import { currentUser } from "@/server/auth";
import { can, type Permission } from "@/lib/domain";
import { PatientProfile } from "@/features/patients";
import { Invoice } from "@/features/billing";
import { DischargeSummary } from "@/features/discharge";
export default async function DetailPage({
  params,
}: {
  params: Promise<{ section: string; id: string }>;
}) {
  const { section, id } = await params;
  const user = await currentUser();
  if (!user) return null;
  if (!["patients", "billing", "discharge"].includes(section)) notFound();
  if (!can(user.role, section as Permission))
    return (
      <div className="panel">
        <h1>Access restricted</h1>
      </div>
    );
  if (section === "patients")
    return <PatientProfile id={id} role={user.role} />;
  if (section === "billing") return <Invoice role={user.role} id={id} />;
  return <DischargeSummary id={id} />;
}
