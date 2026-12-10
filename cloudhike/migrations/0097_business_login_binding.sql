-- Bind each one-use transfer to a host-only nonce established in the receiving
-- browser. A copied link cannot sign a different browser into another account.
ALTER TABLE afyadawa_primary.business_login_transfers ADD COLUMN binding_hash text NOT NULL DEFAULT '';
