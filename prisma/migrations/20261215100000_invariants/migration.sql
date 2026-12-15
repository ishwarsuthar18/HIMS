CREATE UNIQUE INDEX "active_doctor_slot" ON "Appointment" ("doctorId", "startsAt") WHERE "status" <> 'CANCELLED';
CREATE UNIQUE INDEX "active_patient_admission" ON "Admission" ("patientId") WHERE "status" <> 'DISCHARGED';
CREATE UNIQUE INDEX "active_bed_admission" ON "Admission" ("bedId") WHERE "status" <> 'DISCHARGED';
ALTER TABLE "Bill" ADD CONSTRAINT "bill_amounts" CHECK ("subtotal">=0 AND "discount">=0 AND "discount"<="subtotal" AND "tax">=0 AND "total"="subtotal"-"discount"+"tax" AND "paid">=0 AND "paid"<="total");
ALTER TABLE "BillItem" ADD CONSTRAINT "item_amounts" CHECK ("quantity">0 AND "unitPrice">=0);
ALTER TABLE "Payment" ADD CONSTRAINT "positive_payment" CHECK ("amount">0);
ALTER TABLE "Doctor" ADD CONSTRAINT "positive_fee" CHECK ("fee">=0);
ALTER TABLE "Bed" ADD CONSTRAINT "positive_rate" CHECK ("dailyRate">=0);
ALTER TABLE "DoctorAvailability" ADD CONSTRAINT "valid_availability" CHECK ("day" BETWEEN 0 AND 6 AND "startMinute">=0 AND "endMinute"<=1440 AND "slotMinutes">0 AND "startMinute"+"slotMinutes"<="endMinute");
