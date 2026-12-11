-- Dos etiquetas de nota: observaciones y acciones.
-- Migración aditiva y compatible: las filas existentes se leen como observaciones.

ALTER TABLE "registro_nota_revision"
ADD COLUMN "note_type" VARCHAR(16) NOT NULL DEFAULT 'observation';

ALTER TABLE "registro_borrador"
ADD COLUMN "note_type" VARCHAR(16) NOT NULL DEFAULT 'observation';
