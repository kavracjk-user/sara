-- Fase de demostración: registro de alertas que la ingesta no pudo investigar.
-- No destructiva e idempotente. Las bases nuevas ya lo traen en schema.sql.
-- La necesita el comando de ingesta (no la API).
-- Aplicar:  docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/sql/migraciones/005_ingesta_fallo.sql
CREATE TABLE IF NOT EXISTS ingesta_fallo (
    nombre        TEXT NOT NULL,                 -- nombre de la marca de ingesta
    id_alerta     TEXT NOT NULL,                 -- _id en el indexador de Wazuh
    regla_id      TEXT,
    intentos      INTEGER NOT NULL DEFAULT 1,
    ultimo_error  TEXT NOT NULL,                 -- ya filtrado: sin credenciales
    saltada       BOOLEAN NOT NULL DEFAULT FALSE,
    primera_vez   TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultima_vez    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (nombre, id_alerta)
);
