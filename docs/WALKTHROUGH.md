# Five-minute reviewer walkthrough

Use a fresh fictional patient. Sign in as Admin using credentials shared privately by the owner. This allows demonstration of the whole journey without switching accounts; separate roles are described in the README.

## 0:00 — Overview and registration

Open the dashboard. Point out live counts and ward occupancy. Go to Patients → Register patient. Enter fictional demographics and emergency contact information. Save and note the generated `WD-` UHID. Open the patient record.

## 0:45 — OPD visit

Choose Book appointment. Select a department, doctor and a future available slot. Enter a demo reason and confirm. Search the patient's name in Appointments, check in, and select Consult.

Enter fictional symptoms, diagnosis, notes and advice. Add a manually entered demo prescription. Complete the consultation and confirm the action. The appointment becomes COMPLETED and patient history gains the consultation.

## 1:45 — Admission and bed allocation

Select Admit from consultation. Choose the attending doctor and an available bed, then enter the reason and admit. Open Ward & beds to show that the bed is OCCUPIED. Another admission cannot allocate it; this is enforced in PostgreSQL and the API, not only in the dropdown.

## 2:30 — Itemised invoice

In Admissions, choose Create bill for the new admission. Click Add room charges, then Add charge for a fictional service. Leave tax at zero. Create the invoice. Show subtotal, discount, tax, total, payment history and outstanding balance. Print / Save PDF opens the browser's print view.

## 3:15 — Billing clearance

Choose Continue to discharge. Enter a final diagnosis, discharge summary and follow-up instructions; save. Click Finalise discharge and confirm. The server blocks it and shows the exact outstanding amount.

Open the invoice. Record a partial payment and show the remaining balance. Record the remainder. Every payment is confirmed and the server prevents overpayment and duplicate retries.

## 4:15 — Discharge and history

Return to discharge and finalise. Show the DISCHARGED admission and released AVAILABLE bed. Open the printable summary, then the patient profile to show the connected appointment, consultation, admission, invoice and discharge history. Sign out.

## Optional role checks

- Reception: register, book and admit; private financial APIs return 403.
- Doctor: sees assigned visits and prepares summaries; cannot access another doctor's appointment by editing the URL.
- Billing: creates invoices, records payments and finalises settled discharge; cannot write clinical consultations.
- Nurse: views occupancy and changes cleaning/maintenance states only for non-occupied beds.

If an operation fails, retain the error and investigate; do not bypass dues checks or alter records directly to make the demonstration pass.
