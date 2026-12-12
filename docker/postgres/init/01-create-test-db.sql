-- Runs once, when the Docker volume is first initialised.
-- The development database (seatwise) is created by POSTGRES_DB; tests need their own
-- database so that truncation between tests can never touch development data.
CREATE DATABASE seatwise_test OWNER seatwise;
