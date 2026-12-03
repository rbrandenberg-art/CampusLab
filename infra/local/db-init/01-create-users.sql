-- Usuarios/esquemas para desarrollo LOCAL (gvenzl/oracle-free -> PDB FREEPDB1).
-- Los nombres coinciden con los DB_USER que espera cada microservicio.
ALTER SESSION SET CONTAINER = FREEPDB1;

CREATE USER campuslab_bookings IDENTIFIED BY "campuslab" QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE TO campuslab_bookings;

CREATE USER campuslab_catalog IDENTIFIED BY "campuslab" QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE TO campuslab_catalog;

CREATE USER campuslab_audit IDENTIFIED BY "campuslab" QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE TO campuslab_audit;

CREATE USER campuslab_report IDENTIFIED BY "campuslab" QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE TO campuslab_report;
