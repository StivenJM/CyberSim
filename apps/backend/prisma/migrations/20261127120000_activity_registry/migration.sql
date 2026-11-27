-- Registro de actuaciones y anotaciones del estudiante.
-- Migración aditiva: no modifica tablas existentes ni datos históricos.

CREATE TABLE "registro_intento" (
    "id" UUID NOT NULL,
    "id_estudiante" INTEGER NOT NULL,
    "id_curso" INTEGER,
    "slug_escenario" VARCHAR(120) NOT NULL,
    "id_revision_escenario" UUID,
    "revision_escenario_numero" INTEGER,
    "content_hash_escenario" VARCHAR(80),
    "case_id" VARCHAR(64),
    "id_intento_ledger" VARCHAR(64),
    "id_progreso" INTEGER,
    "modalidad" VARCHAR(16) NOT NULL,
    "estado" VARCHAR(24) NOT NULL,
    "previous_attempt_id" UUID,
    "creation_key" VARCHAR(128) NOT NULL,
    "app_version" VARCHAR(64) NOT NULL,
    "instrumentation_version" VARCHAR(64) NOT NULL,
    "contract_version" INTEGER NOT NULL,
    "storage_version" INTEGER NOT NULL,
    "writer_generation" INTEGER NOT NULL DEFAULT 0,
    "writer_session_id" VARCHAR(64),
    "lease_expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "finalized_at" TIMESTAMPTZ(6),
    "delivered_at" TIMESTAMPTZ(6),
    "abandoned_at" TIMESTAMPTZ(6),

    CONSTRAINT "registro_intento_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_sesion_uso" (
    "id" VARCHAR(64) NOT NULL,
    "attempt_id" UUID NOT NULL,
    "generation" INTEGER NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "closed_at" TIMESTAMPTZ(6),
    "client_kind" VARCHAR(32),
    "user_agent_hash" VARCHAR(80),

    CONSTRAINT "registro_sesion_uso_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_evento" (
    "event_id" VARCHAR(64) NOT NULL,
    "attempt_id" UUID NOT NULL,
    "session_id" VARCHAR(64) NOT NULL,
    "client_sequence" INTEGER NOT NULL,
    "server_sequence" SERIAL NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "resource_refs" JSONB NOT NULL,
    "correlation_id" VARCHAR(64),
    "occurred_at_client" TIMESTAMPTZ(6) NOT NULL,
    "elapsed_monotonic_ms" INTEGER,
    "received_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_role" VARCHAR(16) NOT NULL,
    "origin" VARCHAR(24) NOT NULL,
    "outcome" VARCHAR(16),
    "phase_id" VARCHAR(64),
    "payload" JSONB NOT NULL,
    "late" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "registro_evento_pkey" PRIMARY KEY ("event_id")
);

CREATE TABLE "registro_nota" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "scope_key" VARCHAR(300) NOT NULL,
    "title" VARCHAR(300),
    "state" VARCHAR(16) NOT NULL DEFAULT 'active',
    "current_revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "archived_at" TIMESTAMPTZ(6),

    CONSTRAINT "registro_nota_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_nota_revision" (
    "id" UUID NOT NULL,
    "note_id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "resource_refs" JSONB NOT NULL,
    "author_role" VARCHAR(16) NOT NULL,
    "operation_id" VARCHAR(64) NOT NULL,
    "client_created_at" TIMESTAMPTZ(6),
    "created_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "previous_revision" INTEGER,
    "context" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "registro_nota_revision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_borrador" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "scope_key" VARCHAR(300) NOT NULL,
    "text" TEXT NOT NULL,
    "resource_refs" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "registro_borrador_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_diagnostico" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "revision" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "cited_refs" JSONB NOT NULL,
    "context" JSONB NOT NULL DEFAULT '{}',
    "operation_id" VARCHAR(64) NOT NULL,
    "sealed_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "previous_diagnosis_id" UUID,

    CONSTRAINT "registro_diagnostico_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_entrega" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "delivered_at_server" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot_version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "content_hash" VARCHAR(80) NOT NULL,
    "cutoff_server_sequence" INTEGER NOT NULL,
    "receipt" JSONB NOT NULL,
    "limites" JSONB NOT NULL,

    CONSTRAINT "registro_entrega_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_artefacto" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "content_hash" VARCHAR(80) NOT NULL,
    "content" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registro_artefacto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_operacion" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "operation_id" VARCHAR(64) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "request_hash" VARCHAR(80) NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registro_operacion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "registro_exportacion" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "id_profesor" INTEGER NOT NULL,
    "export_kind" VARCHAR(16) NOT NULL,
    "generated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cutoff" JSONB NOT NULL,
    "content_hash" VARCHAR(80) NOT NULL,

    CONSTRAINT "registro_exportacion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "registro_intento_creacion_key" ON "registro_intento"("id_estudiante", "creation_key");
CREATE UNIQUE INDEX "registro_intento_id_intento_ledger_key" ON "registro_intento"("id_intento_ledger");
CREATE UNIQUE INDEX "registro_intento_id_progreso_key" ON "registro_intento"("id_progreso");
CREATE INDEX "registro_intento_estudiante_curso_idx" ON "registro_intento"("id_estudiante", "id_curso", "created_at");
CREATE INDEX "registro_intento_curso_estado_idx" ON "registro_intento"("id_curso", "estado");
CREATE INDEX "registro_intento_escenario_idx" ON "registro_intento"("slug_escenario", "created_at");

CREATE UNIQUE INDEX "registro_sesion_generacion_key" ON "registro_sesion_uso"("attempt_id", "generation");
CREATE INDEX "registro_sesion_attempt_idx" ON "registro_sesion_uso"("attempt_id", "opened_at");

CREATE UNIQUE INDEX "registro_evento_server_sequence_key" ON "registro_evento"("server_sequence");
CREATE UNIQUE INDEX "registro_evento_secuencia_key" ON "registro_evento"("session_id", "client_sequence");
CREATE INDEX "registro_evento_attempt_seq_idx" ON "registro_evento"("attempt_id", "server_sequence");
CREATE INDEX "registro_evento_attempt_time_idx" ON "registro_evento"("attempt_id", "occurred_at_client");
CREATE INDEX "registro_evento_evento_idx" ON "registro_evento"("event_id");

CREATE INDEX "registro_nota_attempt_estado_idx" ON "registro_nota"("attempt_id", "state", "updated_at");

CREATE UNIQUE INDEX "registro_revision_numero_key" ON "registro_nota_revision"("note_id", "revision");
CREATE UNIQUE INDEX "registro_revision_operacion_key" ON "registro_nota_revision"("attempt_id", "operation_id");
CREATE INDEX "registro_revision_attempt_idx" ON "registro_nota_revision"("attempt_id", "created_at_server");

CREATE UNIQUE INDEX "registro_borrador_scope_key" ON "registro_borrador"("attempt_id", "scope_key");

CREATE UNIQUE INDEX "registro_diagnostico_revision_key" ON "registro_diagnostico"("attempt_id", "kind", "revision");
CREATE UNIQUE INDEX "registro_diagnostico_operacion_key" ON "registro_diagnostico"("attempt_id", "operation_id");

CREATE UNIQUE INDEX "registro_entrega_attempt_id_key" ON "registro_entrega"("attempt_id");

CREATE INDEX "registro_artefacto_attempt_idx" ON "registro_artefacto"("attempt_id", "created_at");

CREATE UNIQUE INDEX "registro_operacion_id_key" ON "registro_operacion"("attempt_id", "operation_id");
CREATE INDEX "registro_operacion_attempt_idx" ON "registro_operacion"("attempt_id", "created_at");

CREATE INDEX "registro_exportacion_attempt_idx" ON "registro_exportacion"("attempt_id", "generated_at");
CREATE INDEX "registro_exportacion_profesor_idx" ON "registro_exportacion"("id_profesor", "generated_at");

ALTER TABLE "registro_intento" ADD CONSTRAINT "fk_registro_intento_estudiante" FOREIGN KEY ("id_estudiante") REFERENCES "estudiante"("id_estudiante") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "registro_intento" ADD CONSTRAINT "fk_registro_intento_curso" FOREIGN KEY ("id_curso") REFERENCES "curso"("id_curso") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "registro_intento" ADD CONSTRAINT "fk_registro_intento_revision" FOREIGN KEY ("id_revision_escenario") REFERENCES "revision_escenario"("id_revision_escenario") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "registro_intento" ADD CONSTRAINT "fk_registro_intento_progreso" FOREIGN KEY ("id_progreso") REFERENCES "progreso"("id_progreso") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "registro_sesion_uso" ADD CONSTRAINT "fk_registro_sesion_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_evento" ADD CONSTRAINT "fk_registro_evento_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "registro_evento" ADD CONSTRAINT "fk_registro_evento_sesion" FOREIGN KEY ("session_id") REFERENCES "registro_sesion_uso"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "registro_nota" ADD CONSTRAINT "fk_registro_nota_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_nota_revision" ADD CONSTRAINT "fk_registro_revision_nota" FOREIGN KEY ("note_id") REFERENCES "registro_nota"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "registro_nota_revision" ADD CONSTRAINT "fk_registro_revision_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_borrador" ADD CONSTRAINT "fk_registro_borrador_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_diagnostico" ADD CONSTRAINT "fk_registro_diagnostico_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_entrega" ADD CONSTRAINT "fk_registro_entrega_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_artefacto" ADD CONSTRAINT "fk_registro_artefacto_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_operacion" ADD CONSTRAINT "fk_registro_operacion_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "registro_exportacion" ADD CONSTRAINT "fk_registro_exportacion_intento" FOREIGN KEY ("attempt_id") REFERENCES "registro_intento"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "registro_exportacion" ADD CONSTRAINT "fk_registro_exportacion_profesor" FOREIGN KEY ("id_profesor") REFERENCES "profesor"("id_profesor") ON DELETE NO ACTION ON UPDATE NO ACTION;
