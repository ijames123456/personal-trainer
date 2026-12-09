-- Runs only when the data volume is empty (first start). It is not a migration.
-- Integration tests use this database; they delete data, so the name must end in _test.
CREATE DATABASE personal_trainer_test;
