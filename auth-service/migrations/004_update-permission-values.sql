-- Up Migration: Update permission values to match role model
-- Permission values: 'owner', 'co_owner', 'viewer'

ALTER TABLE policies ALTER COLUMN permission SET DEFAULT 'viewer';

UPDATE policies SET permission = 'co_owner' WHERE permission = 'write';
UPDATE policies SET permission = 'viewer' WHERE permission = 'read';

---- undo ----

ALTER TABLE policies ALTER COLUMN permission SET DEFAULT 'read';

UPDATE policies SET permission = 'write' WHERE permission = 'co_owner';
UPDATE policies SET permission = 'read' WHERE permission = 'viewer';
