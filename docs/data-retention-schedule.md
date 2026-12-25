# IntentHarbour data retention schedule

**Owner:** IntentHarbour  
**Status:** Initial operational schedule  
**Last reviewed:** 25 December 2026  
**Review frequency:** At least annually, and whenever the business model, legal requirements or data collected materially change.

This schedule is an operational starting point. Retention periods must be reviewed against the actual purposes, supplier agreements, tax status and applicable legal obligations. UK GDPR does not prescribe one universal retention period. Records should be erased or anonymised when no longer needed.

| Record category | Standard retention / review point | Action at end of period |
|---|---|---|
| Customer lead/enquiry details | Review 24 months after closure or last meaningful activity | Delete or anonymise contact details and free-text content where no longer needed. Check supplier, complaint and financial links first. |
| Partnership enquiries and unconverted supplier prospects | Review 24 months after last meaningful contact | Delete or anonymise unless there is a documented continuing relationship or dispute. |
| Active supplier contact/account details | Keep while relationship and portal access are active; review when relationship ends | Remove unnecessary contact details and disable access when no longer required. Keep separately required contract/accounting evidence. |
| Supplier invoice, payment and accounting records | Normally 6 years from the relevant invoice/transaction date where needed for tax/accounting | Securely delete when the applicable statutory/business retention period expires and no dispute or legal hold applies. Check tax status and record type. |
| Customer confirmation and supplier assignment notification logs | Review 12 months after the notification | Delete routine delivery/audit details unless needed for a complaint, security investigation or dispute. |
| Invoice issue, payment receipt and payment-reminder audit records | Retain with the related financial record, normally up to 6 years | Delete when the associated financial record can lawfully be disposed of and no dispute/legal hold remains. |
| Supplier authentication accounts | While the account is active and needed for portal access | Disable/remove access when the supplier relationship ends, subject to a documented access and dispute review. |
| Technical/security logs held by hosting or email vendors | Follow the relevant provider's configured retention and contract terms | Review vendor settings and minimise retention where configurable. Do not assume application database retention controls these logs. |

## Safe handling rules

1. Do not delete a lead solely because it is old. Check its current status, supplier tracking, revenue entries, invoice links, complaints and legal holds.
2. Where a lead is linked to a supplier charge or invoice, consider whether customer-identifying fields can be anonymised while preserving a minimal transaction reference. Do not destroy evidence needed for a genuine billing dispute.
3. Do not delete invoice or payment records as part of routine lead cleanup.
4. Review access to supplier and administrator accounts when a relationship ends.
5. Record the reason and date for any exceptional extension of a retention period.
6. Process valid data-rights requests separately and promptly. A standard schedule does not override an individual's rights.
7. Do not run bulk deletion scripts in production until the affected records have been reviewed and a restorable backup is available.

## Implementation status

The schedule is documented and the public Privacy Policy describes these review periods. Automatic deletion is deliberately not enabled yet. The current schema links leads to supplier tracking, revenue and invoices, so a deletion workflow must be designed to preserve financial integrity and legal evidence.

## Guidance

- ICO, Storage limitation: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/
- HMRC, VAT record keeping: https://www.gov.uk/guidance/record-keeping-for-vat-notice-70021
