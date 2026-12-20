-- Les nouveaux comptes peuvent être trouvés par leur nom (désactivable). Les comptes existants ne changent pas.
ALTER TABLE users ALTER COLUMN discoverable SET DEFAULT true;
