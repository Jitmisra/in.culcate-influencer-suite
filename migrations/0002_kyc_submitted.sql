-- Distinguish "signed up but hasn't filled KYC" from "ready for admin review".
-- Admin queue at /admin/influencers?status=pending hides rows where this is NULL.
ALTER TABLE influencers ADD COLUMN kyc_submitted_at TEXT;

-- Existing rows that already have a full_name are treated as if they had
-- submitted at the time of their last update — so the admin queue keeps
-- showing influencers approved before this migration.
UPDATE influencers SET kyc_submitted_at = updated_at WHERE full_name IS NOT NULL;
