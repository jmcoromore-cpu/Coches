# Coches 🚗⛽

App familiar para apuntar los repostajes de vuestros vehículos y ver kilómetros, gasto, consumo medio y precio del combustible, mes a mes y año a año.

- **Web instalable en el móvil** (iPhone y Android) y usable en el ordenador.
- **Compartida**: todos los de la familia ven y apuntan los mismos datos desde su móvil.
- **Lee las fotos** del surtidor y del cuadro y rellena los datos sola (opcional).
- **Gratis**: GitHub Pages aloja la web y Supabase guarda los datos y las fotos.

---

## Cómo está montada

| Pieza | Para qué sirve | Dónde |
|---|---|---|
| GitHub Pages | Publica la web (este repositorio) | github.com |
| Supabase | Base de datos, fotos e inicio de sesión por email | supabase.com |
| Gemini (Google) | Lee los números de las fotos (opcional) | aistudio.google.com |

Los datos **no** se guardan en GitHub: el repositorio solo tiene el código. Cada familiar entra con su email y solo pueden ver los datos los emails que añadas a la lista *Familia*.

---

## Puesta en marcha (unos 30–40 minutos, una sola vez)

### 1. Crea el proyecto de Supabase

1. Entra en **supabase.com** y crea una cuenta (puedes usar tu cuenta de GitHub).
2. Pulsa **New project**:
   - *Name*: `coches`
   - *Database password*: invéntate una y guárdala (casi nunca la necesitarás).
   - *Region*: una de Europa (por ejemplo, *Frankfurt* o *Paris*).
3. Espera un par de minutos a que termine de crearse.

### 2. Crea la base de datos

1. En el menú de la izquierda, abre **SQL Editor** y pulsa **New query**.
2. Abre el archivo [`supabase/schema.sql`](supabase/schema.sql) de este proyecto, copia **todo** y pégalo.
3. **Importante:** en las últimas líneas cambia `tu-email@ejemplo.com` y `Tu nombre` por tu email y tu nombre. Ese email será el primer miembro de la familia.
4. Pulsa **Run**. Debe aparecer *Success*.

### 3. Copia la dirección y la clave de tu proyecto

1. En Supabase, abre **Project Settings** (rueda dentada) → **API Keys**.
2. Copia la **Publishable key** (empieza por `sb_publishable_`).
3. Copia también la **Project URL** (`https://xxxxx.supabase.co`). La encontrarás en **Project Settings → Data API**, o en el botón **Connect** de la parte de arriba.
4. Abre el archivo [`js/config.js`](js/config.js) y pega las dos donde pone `TU-PROYECTO` y `PEGA_AQUI_TU_CLAVE`.

> La clave *publishable* está pensada para ir en la web: es pública. Lo que protege los datos son las reglas de la base de datos que creaste en el paso 2.

### 4. Sube la app a GitHub

1. En **github.com**, pulsa **New repository**:
   - *Repository name*: `coches`
   - Márcalo como **Public** (GitHub Pages gratis lo necesita; recuerda que ahí solo va el código, no vuestros datos).
   - Pulsa **Create repository**.
2. En la página del repositorio vacío, pulsa **uploading an existing file**.
3. Arrastra **todo el contenido** de la carpeta `coches` (los archivos `index.html`, `sw.js`, `manifest.webmanifest`, `README.md` y las carpetas `css`, `js`, `icons` y `supabase`). Arrastra lo que hay *dentro* de la carpeta, no la carpeta en sí.
4. Pulsa **Commit changes**.

> Si no editaste `js/config.js` antes de subirlo, puedes hacerlo ahora en GitHub: abre el archivo, pulsa el lápiz ✏️, pega la URL y la clave, y pulsa **Commit changes**.

### 5. Publica la web con GitHub Pages

1. En el repositorio, ve a **Settings → Pages**.
2. En *Build and deployment* → *Source*, elige **Deploy from a branch**.
3. En *Branch*, elige **main** y la carpeta **/ (root)**, y pulsa **Save**.
4. Espera 1–2 minutos y recarga esa página: arriba aparecerá la dirección de tu app, del estilo
   **`https://TU-USUARIO.github.io/coches/`**

### 6. Dile a Supabase cuál es la dirección de tu app

1. En Supabase, abre **Authentication → URL Configuration**.
2. En **Site URL**, pon la dirección de tu app (`https://TU-USUARIO.github.io/coches/`).
3. En **Redirect URLs**, pulsa **Add URL** y añade la misma dirección. Guarda.

### 7. Añade el código de 6 cifras al correo de acceso

Así se puede entrar escribiendo un código, que es lo que mejor funciona con la app instalada en el iPhone (el enlace del correo se abriría en Safari, no en la app).

1. En Supabase, abre **Authentication → Emails** (plantillas de correo) → **Magic Link**.
2. Cambia el asunto a `Tu código para Coches` y deja el cuerpo así, por ejemplo:

   ```html
   <h2>Entrar en Coches</h2>
   <p>Tu código es: <strong style="font-size:24px">{{ .Token }}</strong></p>
   <p>O pulsa este enlace: <a href="{{ .ConfirmationURL }}">entrar</a></p>
   ```
3. Guarda.

> El servicio de correo que trae Supabase gratis envía pocos correos por hora. Para una familia sobra: cada móvil inicia sesión una vez y se queda dentro.

### 8. (Opcional) Lectura automática de las fotos

Sin este paso la app funciona igual: se suben las fotos y los datos se escriben a mano.

1. **Clave de Gemini:** entra en **aistudio.google.com** con tu cuenta de Google → **Get API key** → **Create API key**. Cópiala.
2. **Crea la función en Supabase:** abre **Edge Functions** → **Deploy a new function** → **Via Editor**.
   - Nombre: `leer-foto` (exactamente así).
   - Borra el código de ejemplo y pega todo el contenido de [`supabase/functions/leer-foto/index.ts`](supabase/functions/leer-foto/index.ts).
   - Pulsa **Deploy**.
3. En la pestaña **Details** de la función, **desactiva** la verificación de JWT (*Verify JWT* / *Enforce JWT verification*). La función ya comprueba por su cuenta que quien la llama es de la familia.
4. **Guarda la clave:** en **Edge Functions → Secrets** (o *Project Settings → Edge Functions*) añade un secreto:
   - Nombre: `GEMINI_API_KEY`, valor: la clave que copiaste.
   - (Opcional) `GEMINI_MODEL` si algún día quieres usar otro modelo. Por defecto usa `gemini-3.5-flash`.

> En el plan gratuito de Gemini, Google puede usar lo que envías para mejorar sus productos. Aquí solo se mandan fotos del surtidor y del cuadro, pero conviene saberlo.

---

## Primer uso

1. Abre `https://TU-USUARIO.github.io/coches/`.
2. Escribe tu email (el que pusiste en el paso 2), pulsa **Enviarme el código** y escribe el código que te llega.
3. Pulsa **Añadir vehículo** y crea vuestros coches ("Coche rojo", "Seat León"…).
4. Apunta el primer repostaje de cada uno. El primero sirve de punto de partida, así que el consumo empieza a salir a partir del segundo.

**Consejo:** si tenéis tickets o fotos de repostajes anteriores, podéis meterlos con su fecha para tener historial desde el principio.

## Compartir con la familia

1. En la app, abre el menú → **Familia**.
2. Escribe el nombre y el email de cada familiar y pulsa **Añadir a la familia**.
3. Mándales por WhatsApp el enlace de la app. Entrarán con su email y el código, igual que tú.

Si alguien entra con un email que no está en la lista, verá el mensaje *"Casi estás"*. Añádelo y que pulse **Ya me han añadido**.

## Instalar la app en el móvil

- **iPhone (Safari):** abre el enlace → botón **Compartir** (cuadrado con flecha) → **Añadir a pantalla de inicio**.
- **Android (Chrome):** abre el enlace → menú **⋮** → **Instalar aplicación** (o **Añadir a pantalla de inicio**).

Queda un icono **Coches** como el de cualquier app. Después de instalarla, inicia sesión desde dentro de la app con el código.

---

## Cómo se calculan los datos

- **Km recorridos** = km totales de este repostaje − km totales del repostaje anterior. No hace falta reiniciar el parcial.
- **Consumo (L/100 km)** se calcula de depósito lleno a depósito lleno. Si un día no llenáis (por ejemplo, 20 €), marcad **"No he llenado el depósito"**: esos litros se suman al siguiente llenado y el consumo sale bien.
- **Aviso de consumo alto**: si un consumo supera en más de un 15 % la media de los últimos repostajes, se marca en rojo en el garaje y en el historial.
- **Precio medio del litro** = gasto ÷ litros del periodo. **Coste por km** = gasto ÷ km.
- Si dos de los tres valores (litros, €/litro, total) están escritos, la app calcula el tercero.

## Hacer cambios más adelante

Cualquier archivo se puede editar en GitHub (lápiz ✏️ → **Commit changes**). La web se actualiza sola en uno o dos minutos.

## Copias de seguridad

En **Historial** tienes **Exportar a Excel (CSV)** para cada vehículo. Además, todo está en tu proyecto de Supabase (**Table Editor**).

## Problemas frecuentes

| Qué pasa | Solución |
|---|---|
| Sale "Falta un paso" | `js/config.js` sigue con los valores de ejemplo: pega la URL y la clave (paso 3). |
| No llega el correo | Mira en spam. Si has pedido varios seguidos, espera un rato (límite de envíos). |
| El enlace del correo lleva a una página rara | Revisa el paso 6 (Site URL y Redirect URLs). Mientras tanto, usa el código. |
| "Casi estás" | Ese email no está en la familia: añádelo desde **Familia**. |
| "No se ha podido leer" en las fotos | Comprueba el paso 8: nombre `leer-foto`, *Verify JWT* desactivado y secreto `GEMINI_API_KEY`. En Supabase → Edge Functions → `leer-foto` → **Logs** verás el error. |
| La app no carga datos tras más de una semana sin usarla | Supabase pausa los proyectos gratuitos con poca actividad durante 7 días (te avisa por correo antes). Entra en supabase.com, abre el proyecto y pulsa **Resume project**: vuelve con todos los datos. |

## Estructura del proyecto

```
index.html               Página de la app
css/styles.css           Estilos
js/config.js             ← Tu URL y clave de Supabase
js/app.js                Pantallas y lógica
js/calculos.js           Cálculos de km, consumo y estadísticas
sw.js, manifest.webmanifest, icons/   Para instalarla en el móvil
supabase/schema.sql      Base de datos y permisos (paso 2)
supabase/functions/leer-foto/index.ts  Lectura de fotos (paso 8)
```
