export type Patient = {
  id: string;
  uhid: number;
  name: string;
  dob: string;
  gender: string;
  phone: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  bloodGroup: string | null;
};
export type Department = {
  id: string;
  name: string;
  description: string;
  active: boolean;
};
export type Availability = {
  day: number;
  startMinute: number;
  endMinute: number;
  slotMinutes: number;
};
export type Doctor = {
  id: string;
  name: string;
  departmentId: string;
  department: Department;
  speciality: string;
  phone: string;
  fee: number;
  active: boolean;
  userId: string | null;
  availability: Availability[];
};
export type Ward = {
  id: string;
  name: string;
  type: string;
  description: string;
};
export type Room = {
  id: string;
  number: string;
  type: string;
  wardId: string;
  ward: Ward;
};
export type Bed = {
  id: string;
  number: string;
  roomId: string;
  room: Room;
  dailyRate: number;
  status: string;
};
export type Appointment = {
  id: string;
  patientId: string;
  patient: Patient;
  doctorId: string;
  doctor: Doctor;
  department: Department;
  startsAt: string;
  reason: string;
  status: string;
  consultation?: { id: string } | null;
};
export type Prescription = {
  medicine: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
};
export type Consultation = {
  id: string;
  patientId: string;
  doctorId: string;
  patient: Patient;
  doctor: Doctor;
  symptoms: string;
  diagnosis: string;
  notes: string;
  advice: string;
  createdAt: string;
  prescriptions: Prescription[];
};
export type BillItem = {
  category: string;
  description: string;
  quantity: number;
  unitPrice: number;
};
export type Payment = {
  id: string;
  amount: number;
  mode: string;
  reference: string;
  createdAt: string;
};
export type Bill = {
  id: string;
  number: number;
  patientId: string;
  patient: Patient;
  admissionId: string | null;
  admission: Admission | null;
  appointmentId: string | null;
  subtotal: number;
  discount: number;
  taxBps: number;
  tax: number;
  total: number;
  paid: number;
  status: string;
  items: BillItem[];
  payments: Payment[];
  createdAt: string;
};
export type Admission = {
  id: string;
  number: number;
  patientId: string;
  patient: Patient;
  doctorId: string;
  doctor: Doctor;
  bedId: string;
  bed: Bed;
  dailyRate: number;
  admittedAt: string;
  dischargedAt: string | null;
  reason: string;
  status: string;
  bills: Bill[];
  discharge: Discharge | null;
};
export type Discharge = {
  id: string;
  admissionId: string;
  admission: Admission;
  diagnosis: string;
  summary: string;
  advice: string;
  followUpDate: string | null;
  finalisedAt: string | null;
};
export type PatientDetail = Patient & {
  appointments: Appointment[];
  consultations: Consultation[];
  admissions: Admission[];
  bills: Bill[];
};
