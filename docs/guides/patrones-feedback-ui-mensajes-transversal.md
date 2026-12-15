# Guía de Patrones de Feedback y Manejo de Mensajes en la Interfaz (UI)

Esta guía establece los principios de diseño de experiencia de usuario (UX) e implementación técnica para comunicar el estado de las operaciones en las interfaces de cualquier proyecto, diferenciando de forma rigurosa la presentación de éxitos y la resolución de errores en cualquier módulo del sistema.

> **Alcance y tecnologías de los ejemplos:** Esta guía es transversal a los proyectos y no depende de un producto concreto. Los ejemplos de código están escritos en **TypeScript con React**, utilizando sintaxis **TSX** (JSX con tipos) y APIs del navegador. No requieren un framework específico sobre React. Si el proyecto utiliza otro lenguaje, biblioteca de interfaz, framework o plataforma, debe adaptar el código a sus mecanismos equivalentes de estado, renderizado, notificación, desplazamiento, foco y accesibilidad, conservando los principios y comportamientos descritos. Las indicaciones de CSS, DOM y atributos ARIA corresponden a interfaces web; en otras plataformas se utilizan sus equivalentes nativos.

---

## 1. Principio Rector: Separación Estricta entre Éxito y Error

Una de las fallas más comunes en las interfaces web es utilizar un mismo componente genérico (como un banner estático arriba de la página o un toast efímero) para dos naturalezas de eventos completamente opuestas:

1. **Mensajes de Éxito:** Son confirmaciones de que el sistema procesó una acción de manera correcta. Su contenido es efímero y no requiere intervención correctiva por parte del usuario.
2. **Mensajes de Error:** Indican una falla, bloqueo o validación insatisfecha. Su contenido es crítico, requiere acción o comprensión por parte del usuario, y **nunca debe desaparecer por sí solo** mientras la causa del error siga presente.

| Estrategia de feedback | Éxito | Error |
|---|---|---|
| Componente | Toast flotante. | Alerta contextual o alerta de sección + inline. |
| Ubicación | Fijado al viewport. | Directamente adyacente a la sección o campo afectado. |
| Comportamiento | Auto-dismiss. | Persistente. |
| Interrupción | No bloqueante. | Requiere atención para resolver la falla o validación. |
| Interacción | Desaparece tras 5 a 8 segundos o al cerrar. | Auto-scroll suave hacia el problema cuando queda fuera de la vista; corrección, reintento o descarte manual según corresponda. |
| Propósito | Confirmar acción. | Corregir problema. |

---

## 2. Mensajes de Éxito (Toast Flotante)

### Cuándo Utilizarlo
* Confirmación de guardado exitoso de datos ("Los cambios fueron guardados exitosamente").
* Creación de entidades ("Elemento creado con éxito").
* Eliminación de elementos confirmada ("El registro fue eliminado con éxito").
* Actualizaciones puntuales completadas ("Asociación actualizada correctamente").

### Reglas de Diseño e Implementación
1. **Fijación en el Viewport (`position: fixed` / Portaled):** El toast debe mantenerse siempre visible en la pantalla sin importar si el usuario ha realizado scroll vertical. En React, debe renderizarse mediante `createPortal(..., document.body)` para evitar ser recortado o afectado por contenedores con `overflow: hidden`, `position: relative` o `transform`.
2. **Ubicación Estratégica:** Ubicar el toast en una zona visible del viewport, permitiendo coexistir limpiamente con botones flotantes de acción o soporte sin solaparse. La esquina inferior derecha es una opción; las distancias dependen de la distribución y los tamaños de pantalla del proyecto. Por ejemplo, `bottom: 5.5rem; right: 2rem;` ilustra una configuración posible, no coordenadas obligatorias para todos los proyectos.
3. **Auto-desvanecimiento (Auto-dismiss):** Debe desaparecer de manera automática tras un lapso prudencial (entre 4.000 ms y 8.000 ms dependiendo de la longitud del texto).
4. **Indicador Visual de Tiempo:** Debe incorporar una barra de progreso sutil en la parte inferior para comunicar al usuario cuánto tiempo restará visible el mensaje antes de desvanecerse.
5. **Cierre Manual Accesible:** Incluir siempre un botón de descarte (`X`) con `aria-label="Cerrar notificación"`.
6. **Semántica Accesible:** Emplear `role="status"` y `aria-live="polite"` para que las herramientas de asistencia anuncien la confirmación sin interrumpir bruscamente la lectura del usuario.

---

## 3. Mensajes de Error (Alerta Contextual de Sección y Errores Inline)

### Cuándo Utilizarlo
* Errores de validación de formularios que afectan una sección o un conjunto de campos.
* Fallos de comunicación con el servidor al procesar una sección específica o tarjeta independiente.
* Operaciones fallidas en listas, tablas o componentes aislados.

### Reglas de Diseño e Implementación
1. **Proximidad Contextual:** La alerta debe situarse dentro o directamente arriba de la sección o tarjeta donde ocurrió el problema. Nunca debe colocarse un error en una barra flotante lejana que obligue al usuario a adivinar en qué parte de un formulario extenso está el fallo.
2. **Persistencia Obligatoria (No auto-dismiss):** El mensaje de error **no debe desaparecer solo con el tiempo**. Permanece visible hasta que el usuario corrija la condición que provocó el error, vuelva a intentar la acción, o decida descartar la alerta manualmente.
3. **Desplazamiento Suave Automático (Auto-Scroll):**
   * Cuando se produce un error y el elemento afectado está fuera del área visible actual del usuario (por ejemplo, el usuario hizo clic en "Guardar" desde una barra superior fija pero el campo vacío está 400px abajo), la pantalla debe desplazarse automáticamente y de forma suave (`scrollIntoView({ behavior: 'smooth', block: 'center' })`) hacia la alerta de sección o el campo inválido.
   * Tras el desplazamiento, se debe asignar el foco (`focus()`) al primer campo que requiera corrección.
4. **Claridad del Copy:** Evitar tecnicismos de código o excepciones crudas del backend (códigos HTTP, trazas de base de datos). Describir con exactitud qué falta y cómo solucionarlo.
5. **Acciones Contextuales:** Si el error se debió a un fallo transitorio de red o servicio, ofrecer un botón de acción directa como `"Reintentar"`.
6. **Semántica Accesible:** Emplear `role="alert"` y `aria-live="assertive"` para advertir oportunamente al usuario de la interrupción.

---

## 4. Patrón Canónico de Integración en Componentes (Frontend)

Este patrón ilustra cómo implementar la separación de feedback de forma limpia y reutilizable en cualquier pantalla o formulario del sistema.

**Lenguaje y entorno:** TypeScript + React (archivos `.tsx`) para una interfaz web. Los fragmentos se integran dentro del componente que administra el formulario; no constituyen una aplicación autónoma ni requieren un framework adicional sobre React. En JavaScript con React deben eliminarse las anotaciones de tipos; en otros lenguajes o tecnologías deben adaptarse los mecanismos equivalentes sin perder el comportamiento.

**Elementos que aporta cada proyecto:** `useState` corresponde a React. `FormValues`, `Schema.safeParse`, `extractFieldErrors`, `genericService.saveData`, `setLoading`, `name`, `setName`, `styles`, `SectionAlert` y `Toast` representan los tipos, validación, servicio, estado, estilos y componentes de la aplicación consumidora. Estos nombres no obligan a utilizar una biblioteca de validación ni componentes de un producto particular. `SectionAlert` implementa la alerta persistente descrita en la sección 3; `Toast` implementa las reglas de la sección 2, incluido su portal y temporizador. Los identificadores de secciones y campos deben coincidir con los elementos reales del formulario.

**Contrato del mensaje de error del ejemplo:** El acceso a `error?.message` del apartado 4.2 presupone que el servicio entrega un mensaje ya preparado para el usuario. Si el servicio devuelve excepciones técnicas o mensajes sin revisar, el proyecto debe traducirlos a mensajes comprensibles antes de mostrarlos, conforme a la regla de claridad del apartado 3. No debe presentar trazas ni excepciones crudas.

### 4.1 Definición de Estados y Auto-Scroll
```tsx
// 1. Estado para confirmaciones de éxito (Toast efímero)
const [successToast, setSuccessToast] = useState<{
  message: string;
  description?: string;
} | null>(null);

// 2. Estado para errores contextuales por sección (Persistente)
const [sectionErrors, setSectionErrors] = useState<Record<string, string | undefined>>({});

// 3. Estado para errores directos de campo (Inline)
const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

// Helper genérico para scroll suave hacia la sección o campo con error
const scrollToSectionOrField = (sectionId: string, inputId?: string) => {
  if (typeof window === 'undefined') return;
  setTimeout(() => {
    const targetElement = (inputId ? document.getElementById(inputId) : null) || document.getElementById(sectionId);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (inputId) {
        const inputEl = document.getElementById(inputId);
        if (inputEl && 'focus' in inputEl) {
          (inputEl as HTMLElement).focus();
        }
      }
    }
  }, 60);
};
```

### 4.2 Flujo de Manejo en Operaciones Asíncronas
```tsx
const handleSave = async (data: FormValues) => {
  // Validación en cliente
  const validation = Schema.safeParse(data);
  if (!validation.success) {
    const formattedErrors = extractFieldErrors(validation.error);
    setFieldErrors(formattedErrors);
    setSectionErrors({ general: 'Por favor completa todos los campos requeridos.' });
    
    // Conduce la vista hacia el primer campo o sección con problema
    scrollToSectionOrField('section-general', 'first-invalid-input-id');
    return;
  }

  try {
    setLoading(true);
    await genericService.saveData(data);

    // Éxito: limpia errores previos y despliega el toast flotante no intrusivo
    setSectionErrors({});
    setFieldErrors({});
    setSuccessToast({
      message: 'Cambios guardados con éxito.',
      description: 'Los datos fueron sincronizados correctamente.',
    });
  } catch (error: any) {
    // Error: despliega alerta contextual persistente y enfoca la región
    setSectionErrors({ general: error?.message || 'Ocurrió un error al guardar.' });
    scrollToSectionOrField('section-general');
  } finally {
    setLoading(false);
  }
};
```

### 4.3 Renderizado en el JSX
```tsx
return (
  <div>
    {/* Sección o tarjeta con su alerta contextual */}
    <section id="section-general" className={styles.sectionCard}>
      <h2>Datos Principales</h2>

      {/* Alerta contextual de error (persistente, adyacente a la sección) */}
      {sectionErrors.general && (
        <SectionAlert
          id="alert-section-general"
          message={sectionErrors.general}
          onDismiss={() => setSectionErrors((prev) => ({ ...prev, general: undefined }))}
        />
      )}

      {/* Campo con error inline */}
      <div className={styles.field}>
        <label htmlFor="field-name">Nombre *</label>
        <input
          id="field-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={fieldErrors.name ? styles.inputError : styles.input}
        />
        {fieldErrors.name && (
          <span className={styles.fieldError} role="alert">
            {fieldErrors.name}
          </span>
        )}
      </div>
    </section>

    {/* Toast flotante de éxito montado en el viewport mediante Portal */}
    {successToast && (
      <Toast
        message={successToast.message}
        description={successToast.description}
        duration={6000}
        onClose={() => setSuccessToast(null)}
      />
    )}
  </div>
);
```

> [!NOTE]
> **Invariantes vs. Decisiones del Consumidor:**
> Esta guía establece la regla obligatoria de **separación entre éxitos (toasts efímeros) y errores (alertas persistentes con auto-scroll)**. El modelo específico de persistencia que emplee cada pantalla (por ejemplo: guardado por lotes mediante botón manual, auto-guardado continuo en segundo plano mediante `debounce`/`onBlur`, o transacciones modales) es una decisión autónoma de cada módulo consumidor y no altera el patrón de presentación de mensajes aquí definido.

---

## 5. Anexo: Matriz de Selección de Patrones de Feedback y Notificaciones

Para determinar qué tipo de mensaje emplear ante cualquier requerimiento en el producto, utiliza la siguiente matriz canónica de 10 patrones:

| Patrón | Úsalo principalmente cuando... | ¿Debe desaparecer solo? | Ejemplo en el Producto |
|---|---|---|---|
| **Error inline de campo** | El problema pertenece a un campo concreto y se arregla editándolo directamente. | **No**; desaparece cuando el dato ingresado realmente es válido. | *"El título es obligatorio"* debajo del input correspondiente. |
| **Resumen de errores** | Un formulario tiene varios errores simultáneos o es muy largo para revisarlo campo por campo. | **No**; permanece visible hasta que los errores sean resueltos. | *"Hay 3 campos con problemas. Ir al primer campo pendiente."* con enlaces directos. |
| **Alerta contextual / de sección** | Falló una región específica, operación de componente o tarjeta independiente. | **Normalmente no**; debe mantenerse visible hasta solucionar o reintentar. | *"No se pudo actualizar el recurso. Reintentar"* dentro de la tarjeta de la sección. |
| **Banner / message bar** | El problema o estado afecta varias partes del producto o a la sesión general. | **Mientras siga vigente** la condición global. | *"Sin conexión a internet. Los cambios se sincronizarán al reconectar."* |
| **Toast / snackbar** | Feedback breve y confirmatorio cuyo contenido no hace falta recordar ni corregir. | **Sí**, normalmente tras 4 a 8 segundos. | *"Elemento agregado con éxito."* / *"Cambios guardados."* |
| **Modal / alert dialog** | Es imprescindible que el usuario tome una decisión explícita antes de continuar. | **Nunca automáticamente**; requiere confirmación o cancelación explícita. | *"Si cambias de categoría, los elementos se reasignarán. ¿Deseas continuar?"* |
| **Estado de error de componente** | Un widget, panel o gráfica individual falló, pero el resto de la pantalla sigue funcionando. | **Hasta recuperarse** o hasta que el usuario reintente la carga. | Una tarjeta de estadísticas que muestra: *"No se pudieron cargar los datos. [Reintentar]"*. |
| **Estado de error de página** | La tarea principal de esa pantalla no puede realizarse en absoluto. | **Hasta navegar o recuperarse**. | Pantalla 403 de acceso no autorizado o 404 de recurso inexistente con botón de regreso. |
| **Indicador persistente de estado** | Hay una condición continua en segundo plano más que un evento puntual. | **Mientras exista la condición**. | Indicador discreto *"Guardando..."* / *"Cambios guardados"* en una barra superior fija. |
| **Centro / historial de notificaciones** | El evento es asíncrono, diferido en el tiempo o requiere consulta futura. | **Se conserva** en el historial hasta ser leído o archivado por el usuario. | Notificación de sistema: *"El reporte solicitado ha sido generado"*. |

---

## 6. Documentos y Casos de Referencia Relacionados

La adopción de esta guía puede relacionarse con los siguientes documentos y casos del proyecto consumidor. No se presuponen nombres de archivos, rutas de carpetas ni módulos específicos; cada proyecto debe enlazar sus equivalentes reales cuando existan.

* **Caso de aplicación en una pantalla o editor:** Documentar un ejemplo que combine un componente genérico `Toast` para confirmar la creación o actualización y un componente genérico `SectionAlert` para errores contextuales persistentes con auto-scroll. Puede mostrar un modelo de persistencia continua (*auto-save* en segundo plano), conservando la separación entre el guardado y la presentación del feedback.
* **Guía de desarrollo del proyecto:** Relacionar las convenciones de arquitectura y calidad de frontend con la implementación de estados, servicios, estilos y componentes de feedback.
* **Índice general de guías del proyecto:** Incorporar esta guía al mapa de procedimientos y patrones técnicos para facilitar su consulta y reutilización.

Estos documentos complementan la integración local; la comprensión y aplicación de esta guía no dependen de archivos externos de un producto concreto.
