import { BV_SCHEMA } from '@cybersim/exercises'

export const BV_PROJECT_NAME = 'BIBLIOTECAVIVA'

export const BV_README = `BibliotecaViva

El servicio permite consultar el historial de préstamos de la sesión iniciada.

El buscador recibe un título y devuelve los préstamos que coinciden con ese texto. Una búsqueda vacía muestra todo el historial del estudiante.

El archivo src/historial.py contiene la consulta del historial. El archivo src/catalogo.py contiene una consulta del catálogo.

Las consultas ejecutadas pueden revisarse en BibliotecaViva, en Registro de consultas.`

export const BV_CATALOGO_CODE = `def buscar_libro(db, book_id):
    sql = "SELECT book_id, title, author FROM books WHERE book_id = ?"
    return db.execute(sql, (book_id,)).fetchone()`

export const BV_HISTORIAL_PATH = 'src/historial.py'
export const BV_CATALOGO_PATH = 'src/catalogo.py'
export const BV_SCHEMA_PATH = 'datos/esquema.sql'
export const BV_README_PATH = 'README.md'

export const BV_PROJECT_FILES = [
	BV_README_PATH,
	BV_CATALOGO_PATH,
	BV_HISTORIAL_PATH,
	BV_SCHEMA_PATH,
] as const

export const BV_SCHEMA_LINES = BV_SCHEMA.trim().split('\n')

export const BV_FILE_CONTENTS: Readonly<Record<string, readonly string[]>> = {
	[BV_README_PATH]: BV_README.split('\n'),
	[BV_CATALOGO_PATH]: BV_CATALOGO_CODE.split('\n'),
	[BV_SCHEMA_PATH]: BV_SCHEMA_LINES,
}

export const BV_EDIT_SCOPE =
	'Puedes modificar el bloque de consulta de historial.py. Los demás archivos están disponibles para consulta.'
