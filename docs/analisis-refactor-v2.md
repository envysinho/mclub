# Análisis para el refactor v2 (rama `refactor/v2-modelo-datos`)

Análisis hecho leyendo todo el backend (entidades, servicios, controladores, seguridad), el frontend (`lib/api.js`, `Root.jsx`, páginas `classic/` y `next/`), los `docker-compose` y los `docs/`. Cada hallazgo apunta al archivo donde está.

Decisión: **no se crea un repo nuevo**. Se trabaja en esta rama y se migra por fases, con el sistema actual en `main` funcionando mientras tanto.

---

## 0. Resumen

| # | Tema | Gravedad | Fase |
|---|------|----------|------|
| 1 | Borrar un producto borra las ventas y los gastos (plata) | **Crítica** | 1 |
| 2 | Borrar un movimiento puede borrar cliente y membresía en cascada | **Crítica** | 1 |
| 3 | `reference_id` no es una FK real (polimórfico) | Alta | 2 |
| 4 | Montos Yape/efectivo: modelo ambiguo y lógica copiada 3 veces | Alta | 2 |
| 5 | Caja diaria: se recalcula todo de movimientos vivos, nada queda congelado | Alta | 2 |
| 6 | Esquema controlado por `ddl-auto=update` + `RoleSchemaMigration` | Alta | 1 |
| 7 | `DataInitializer` / seed con credenciales fijas | Alta | 1 |
| 8 | IDs `Long` autoincrementales expuestos a toda la API | Media | 3 |
| 9 | Zona horaria inconsistente (`systemDefault` vs `America/Lima`) | Media | 2 |
| 10 | Seguridad: `permitAll` por defecto, token de usuario por API, sin tests | Media | 1–2 |
| 11 | Dos estilos visuales (`classic`/`next`) con código copiado en cada uno, páginas de 2.000 líneas | Media | 4 |
| 12 | Higiene del repo: `node_modules`, `target/`, `dist/` versionados | Media | 0 |
| 13 | Docs y README contradicen la forma de trabajo (Docker local) | Baja | 0 |

---

## 1. Borrados en cascada que destruyen datos (lo de "si borramos algo se borraba lo demás")

Esto es lo que mencionaste, y lo confirmo en el código.

### 1.1 Borrar un producto borra su historial de ventas y de gastos
[ProductService.java:100-108](../backend/src/main/java/com/example/gym/service/ProductService.java#L100-L108):

```java
expenseRepository.deleteByStockMovementIdIn(stockMovementIds);
expenseRepository.deleteByProductId(id);
stockMovementRepository.deleteByProductId(id);
movementRepository.deleteByTypeAndReferenceId(MovementType.PRODUCT_SALE, id);
productRepository.delete(product);
```

Al eliminar un producto del catálogo se borran:
- todas las **ventas** (`Movement` tipo `PRODUCT_SALE`) de ese producto,
- todos los **gastos** de compra de stock,
- todo su kardex.

Consecuencia: los reportes mensuales y diarios de **meses pasados cambian solos**, y la caja de días ya cerrados deja de cuadrar (`CashRegisterService.buildResponse` recalcula desde los movimientos). Es pérdida de datos contables.

**Cambio:** un producto nunca se borra, se **archiva** (`active=false` / `archived_at`). Se oculta del catálogo y de la venta, pero queda en el historial. El borrado físico solo se permite si no tiene ninguna venta ni movimiento (producto creado por error).

### 1.2 Borrar un movimiento arrastra membresía y cliente
[MovementService.java:51-77](../backend/src/main/java/com/example/gym/service/MovementService.java#L51-L77): al borrar un `MEMBERSHIP_SALE` se borra la `ClientMembership` referenciada y, si era el único movimiento y no tiene asistencias, **también el cliente**. Además, borrar el movimiento cambia ingresos pasados.

**Cambio:** los movimientos de dinero son **inmutables**. Para corregir se registra una **anulación** (`voided_at`, `voided_by`, `void_reason`) o un movimiento inverso, nunca un `DELETE`. La membresía pasa a `CANCELLED` (el enum ya existe y no se usa para esto).

### 1.3 Borrar un cliente desvincula sus ventas
[ClientService.java:76-80](../backend/src/main/java/com/example/gym/service/ClientService.java#L76-L80): `clearClientReferences` pone `client_id = NULL` en los movimientos y luego `Client` hace `cascade = ALL, orphanRemoval` sobre membresías y asistencias. Se pierde la asistencia y quedan ventas "sin dueño". 

**Cambio:** el cliente también se **desactiva** (ya existe `active`), no se borra. Para el derecho de borrado de datos personales: anonimizar (nombre, teléfono, documento) y conservar los montos.

### 1.4 Borrar un plan
[MembershipService.java:45-49](../backend/src/main/java/com/example/gym/service/MembershipService.java#L45-L49): `deletePlan` hace `delete` directo. Si hay membresías con ese plan, la FK (`plan_id NOT NULL`) hace fallar la petición con un 500 genérico. Mismo patrón: **archivar** el plan.

### 1.5 Editar un plan cambia el pasado
`Movement.amount` guarda el precio al momento de la venta (bien), pero `ClientMembership` solo guarda `plan_id`. Si se edita el nombre/precio/duración del plan, las membresías antiguas muestran el plan nuevo. **Cambio:** copiar al registrar `plan_name_snapshot`, `price_paid`.

---

## 2. Llaves primarias y foráneas

Estado actual por tabla (todas con `id BIGINT IDENTITY`):

| Tabla | FKs reales | Problemas |
|-------|-----------|-----------|
| `movements` | `client_id` (nullable), `created_by_user_id` | **`reference_id` sin FK**: apunta a `client_memberships.id` o a `products.id` según `type`. Imposible de garantizar, y es lo que obliga al código de borrado manual de arriba |
| `expenses` | `product_id`, `stock_movement_id` (`@OneToOne`), `created_by_user_id` | `product_id` redundante: ya se llega por `stock_movement`. Ambos se pueden desincronizar |
| `client_memberships` | `client_id`, `plan_id` | Sin `ON DELETE` definido; el `access_token` está duplicado en cada fila y se copia entre renovaciones ([MembershipService.java:163-167](../backend/src/main/java/com/example/gym/service/MembershipService.java#L163-L167)) |
| `client_attendances` | `client_id`, `registered_by_user_id` | OK; tiene unique `(client_id, attendance_date)` |
| `stock_movements` | `product_id` | `product.stock` es un contador mutable **y** existe el kardex: dos fuentes de verdad |
| `cash_register_days` | ninguna | Unique por fecha. No hay vínculo con quién abrió/cerró |
| `users` | — | `created_by` en otras tablas sin `ON DELETE`: borrar un usuario con ventas falla |

### Cambios propuestos
1. **Reemplazar `reference_id` por FKs reales** y exclusivas:
   - `movement_membership_id` → `client_memberships`
   - `movement_items` (o `product_id` + `quantity`) → `products`
   - `CHECK` que garantice que exista exactamente una según `type`.
   Mejor aún: separar en `sales` (cabecera: cliente, cajero, método de pago, total) + `sale_items` (membresía o producto, cantidad, precio unitario). Permite vender varias cosas en un cobro.
2. **`ON DELETE RESTRICT`** en todas las FKs de datos contables; nada se borra en cascada a nivel BD.
3. **`expenses`**: dejar solo `stock_movement_id` (el producto sale de ahí).
4. **Stock**: la verdad es el kardex (`SUM(quantity_delta)`); `products.stock` pasa a ser caché actualizada en la misma transacción, o vista.
5. **`access_token`** a una tabla/columna propia del **cliente** (`clients.access_token`), no repetida por membresía.
6. `cash_register_days`: agregar `opened_by`, `closed_by`, `closed_at`.

### IDs y el frontend "solo como viewer"
Lo que planteaste es el diseño correcto. Propuesta:

- **PK interna** `BIGINT` (se mantiene, es rápida para joins) **o UUIDv7**, nunca mostrada como dato de negocio.
- **`public_id` UUID** (único) en cada entidad que la API expone. La API y las URLs usan solo `public_id`. Evita enumerar `/api/clients/1,2,3…` (hoy cualquier `USER` puede recorrer todos los clientes por id).
- **`code` legible** para mostrar (`VTA-000123`, `CLI-0045`), generado por secuencia. El frontend lo muestra en tablas y comprobantes **solo para visualizar/buscar**, sin usarlo en lógica.
- El frontend deja de depender de `id` numérico para nada que no sea la llave del request; las `key` de React usan `public_id`.

Impacto en frontend: [lib/api.js](../frontend/src/lib/api.js) ya centraliza todas las rutas (`/api/clients/${id}`), así que el cambio de tipo del id es mecánico. Lo costoso es revisar las ~16.700 líneas de páginas por comparaciones de `id` y keys.

---

## 3. Yape / efectivo (`yapeAmount`, `cashAmount`)

### Problemas encontrados
1. **Modelo ambiguo.** En `Movement` y `Expense`, `yape_amount` y `cash_amount` solo se llenan si el método es `MIXTO`. Para `EFECTIVO` o `YAPE` quedan `NULL` y el monto se infiere de `amount`. Hay que saber el método para interpretar dos columnas.
2. **Lógica copiada 3 veces:** `cashAmount()/yapeAmount()` en [CashRegisterService.java:143](../backend/src/main/java/com/example/gym/service/CashRegisterService.java#L143), [ReportService.java:158](../backend/src/main/java/com/example/gym/service/ReportService.java#L158) y [ExpenseService.java:106](../backend/src/main/java/com/example/gym/service/ExpenseService.java#L106). Además `setMixedPaymentAmounts` está duplicado en `MembershipService` y `ProductService`, y `validateMixedPayment` en `ExpenseService`.
3. **Sin invariante en BD.** Nada impide `amount=100, yape=30, cash=30`.
4. **"Al borrar se borra lo demás":** como la caja es 100% derivada (ver §4), borrar un movimiento o un producto cambia `cashIncome`/`yapeIncome` y la diferencia de caja de días pasados.
5. **Gastos:** `paid_from_cash_register` solo afecta a la caja. Los reportes (diario y mensual) restan **todos** los gastos de la utilidad, estén o no pagados desde caja; es una decisión de negocio que hoy está implícita y conviene dejar explícita (¿un gasto pagado de bolsillo del dueño es gasto del negocio?).

### Cambio propuesto
Modelo **normalizado de pagos**: una tabla `payments` (varias filas por venta/gasto):

```
payments(id, public_id, sale_id | expense_id, method ENUM(CASH, YAPE), amount, created_at)
CHECK (amount > 0)
```

- `MIXTO` deja de ser un método: es simplemente una venta con dos pagos. Se elimina `yape_amount/cash_amount/payment_method` de `movements` y `expenses`.
- Invariante `SUM(payments.amount) = total` verificada al insertar (servicio + trigger/constraint diferido).
- **Un único** `PaymentBreakdown` en el código (record + función) usado por caja, reportes y gastos.
- Renombrar `EFECTIVO` → `CASH` en el enum (o mantener español, pero decidirlo una vez). En la BD y API en inglés, en la UI en español (`lib/constants.js` ya tiene los labels).
- Si más adelante aparece Plin/transferencia/tarjeta, es una fila nueva del enum, no columnas nuevas.

Migración de datos: `EFECTIVO` → 1 pago CASH por `amount`; `YAPE` → 1 pago YAPE; `MIXTO` → 2 pagos. Es determinista y verificable (la suma por día debe coincidir con la caja actual antes y después).

---

## 4. Caja diaria
[CashRegisterService.java:70-132](../backend/src/main/java/com/example/gym/service/CashRegisterService.java#L70-L132) recalcula ingresos y gastos **en cada lectura** desde los movimientos del día. Un día "cerrado" (`closed = closing != null`) sigue cambiando si se toca el historial.

**Cambio:** al cerrar, **congelar** en `cash_register_days` los totales esperados (`expected_cash`, `expected_yape`, `income_*`, `expenses_*`). Se pueden reabrir solo SUDO/ADMIN con registro de auditoría. Combinado con movimientos inmutables (§1.2), la caja deja de poder cambiar sola.

Otros detalles:
- El día se calcula con `ZoneId.systemDefault()` (ver §6): si el servidor no está en Lima, un cobro de las 20:00 puede caer en el día siguiente.
- `save()` aplica `LocalDate.now()` por defecto y permite sobrescribir cualquier día pasado, también por `USER`.

---

## 5. `DataInitializer`, seed y migraciones

### 5.1 `DataInitializer`
[DataInitializer.java](../backend/src/main/java/com/example/gym/config/DataInitializer.java) corre **en cada arranque**, en **producción**:
- Crea usuarios `sudo/sudo123`, `admin/admin123`, `user/user123` ([UserService.java:51-55](../backend/src/main/java/com/example/gym/service/UserService.java#L51-L55)) si no existen. Si alguien borra `user` en producción, vuelve a aparecer con contraseña pública. Es una puerta trasera conocida, y las credenciales están en el README.
- Siembra planes y productos de ejemplo (Proteína whey, Shaker, Guantes) cuando las tablas están vacías, o sea en la primera instalación real y también si el gimnasio vacía el catálogo.
- `seedAdminIfMissing` no se usa.

**Cambio:**
- Seed de desarrollo solo con perfil `dev` (`@Profile("dev")`), nunca en `prod`.
- En producción, el primer SUDO se crea por variables de entorno (`BOOTSTRAP_SUDO_USER` / `BOOTSTRAP_SUDO_PASSWORD`) **solo si no existe ningún SUDO**, con `must_change_password = true`.
- Planes y productos reales entran por migración versionada o por la UI, no por código.

### 5.2 `ddl-auto=update` + `RoleSchemaMigration`
- [application.properties:6](../backend/src/main/resources/application.properties) usa `ddl-auto=update`: Hibernate altera el esquema de producción sin control ni historial. No renombra, no borra, no migra datos. Es lo que hace imposible el refactor de §2–§3 de forma segura.
- [RoleSchemaMigration.java](../backend/src/main/java/com/example/gym/config/RoleSchemaMigration.java) es una migración **a mano**: consulta `pg_constraint`, hace `DROP CONSTRAINT` y `ADD CONSTRAINT` cada vez que arranca. Es literalmente un Flyway casero, y existe porque `update` no actualiza los `CHECK` de los enums.

**Cambio:** **Flyway** (o Liquibase).
1. Baseline = esquema actual de producción (`V1__baseline.sql`, sacado con `pg_dump --schema-only`).
2. `ddl-auto=validate` en producción.
3. Cada cambio de este documento = una migración `V2__…`, `V3__…` revisable y reversible con respaldo.
4. Eliminar `RoleSchemaMigration` (sus `CHECK` pasan a SQL).
5. Quitar la dependencia de **H2** del `pom.xml` si ya no se usa; para tests usar Testcontainers/Postgres nativo (ver memoria: sin Docker local, usar Postgres nativo o la base de Dokploy).

---

## 6. Fechas y zona horaria
Hay 25 usos de `LocalDate.now()` / `ZoneId.systemDefault()` en `service/`, mientras que `ClientAttendanceService` fija `America/Lima`. Docker pone `TZ=America/Lima`, pero todo depende de esa variable: si el backend corre en un host en UTC (por ejemplo en la infraestructura anterior, Render), el "día de caja" se corta a las 19:00 hora de Lima. No lo verifiqué contra producción; es el riesgo que se ve en el código.

**Cambio:** un único `Clock` bean con `America/Lima` inyectado en todos los servicios. Guardar `Instant` (UTC) y calcular el "día de negocio" siempre con ese reloj. Añadir `business_date` calculado al crear cada venta, para no depender de rangos de `created_at`.

---

## 7. Seguridad
1. [SecurityConfig.java:78](../backend/src/main/java/com/example/gym/config/SecurityConfig.java#L78): `.anyRequest().permitAll()`. Cambiar a `denyAll` salvo lista explícita (los `/api/**` ya están cubiertos, pero cualquier ruta futura fuera de `/api` queda abierta).
2. Las reglas por rol viven en 40 líneas de matchers por ruta. Pasar a `@PreAuthorize` en los controladores/servicios para que el permiso viva junto al código.
3. **`GET /api/users/{id}/token`** devuelve un JWT válido de otro usuario (solo SUDO). Más `impersonate`, que ya hace lo mismo con auditoría por log. Eliminar el primero; dejar solo impersonación con registro en una tabla `audit_log`.
4. JWT de 24 h sin revocación ni refresh; `JWT_SECRET` tiene valor por defecto en `application.properties`. Hacerlo **obligatorio** (sin default) y fallar al arrancar si falta.
5. Los tokens QR de acceso (`access_token`) son permanentes y guardados en texto claro; el QR vale para siempre mientras haya membresía activa. Considerar rotación y guardar el hash.
6. Los links de descarga de QR viven en un `ConcurrentHashMap` en memoria ([MembershipQrDownloadService.java](../backend/src/main/java/com/example/gym/service/MembershipQrDownloadService.java)): se pierden al reiniciar y no funcionan con más de una instancia. Aceptable para un solo contenedor; anotarlo como límite.
7. Los `USER` pueden leer **todos** los clientes y registrar gastos y cierres de caja. Revisar si es lo deseado.
8. CSRF deshabilitado es correcto para JWT en header, pero el token vive en `sessionStorage`: cualquier XSS lo roba. Mantener y revisar `dangerouslySetInnerHTML`.
9. El backend genera HTML a mano (~400 líneas de CSS en `MembershipController`). Moverlo a una plantilla (Thymeleaf) o a una ruta del frontend.

---

## 8. Estructura del backend
- [MembershipController.java](../backend/src/main/java/com/example/gym/controller/MembershipController.java) tiene 715 líneas porque contiene páginas HTML completas. Separar `QrPageController` y plantillas.
- **0 tests** (`src/test` no existe). Antes de tocar el modelo hay que escribir tests de caja/reportes (ver Fase 1) que fijen el comportamiento actual.
- Entidades con getters/setters manuales; podría usar Lombok o records de lectura, es opcional.
- Validaciones de pago y trims duplicados en 4 servicios → extraer a `PaymentService` y un helper.
- `MembershipStatusService.refreshExpiredMemberships()` se llama **dentro de lecturas** (`findAll`, dashboard, validar token), haciendo writes en transacciones `readOnly`. Pasar a un `@Scheduled` diario (a las 00:00 Lima) y/o calcular el estado en la consulta.
- `ClientService.findAll()` hace 1–2 consultas por cliente (`toResponse`): N+1. Paginar y usar una consulta con join.
- `Dashboard` y `Movement` filtran por `findTop20…` ignorando el `limit` (máximo real 20).
- Un solo `GlobalExceptionHandler`; los errores de FK llegan como 500 genérico.

---

## 9. Frontend

### 9.1 Dos estilos visuales con código duplicado
`src/classic/` y `src/next/` son **dos estilos visuales que el usuario elige** (decisión de producto, se mantienen). Pero cada uno trae sus propias páginas, componentes `ui/`, estilos y `App.jsx`, y la lógica de negocio está copiada en ambos (`Clients.jsx` difiere en 656 líneas; 700–2.000 líneas por página). `Root.jsx` recarga la página al cambiar de estilo porque los CSS globales chocan. Consecuencia: cualquier cambio de contrato con el backend (ids, pagos) hay que hacerlo **dos veces**.

**Propuesta:** mantener los dos estilos, pero separar **lógica** de **apariencia**: hooks y capa de datos compartidos (`src/features/<módulo>/`: llamadas a la API, validaciones, cálculo de pagos) y que `classic/` y `next/` solo contengan JSX/estilos que consumen esos hooks. Así un cambio de contrato se hace una vez. Mientras dure el refactor, se adaptan primero los hooks compartidos y luego cada estilo.

### 9.2 Páginas gigantes
`Clients.jsx` (2.055), `Dashboard.jsx` (1.384), `Reports.jsx` (1.176), `Inventory.jsx` (970). Partir en `features/<módulo>/` con componentes, hooks de datos y formularios separados. Hoy `lib/api.js` es una lista plana de 40 funciones y las páginas llaman a `fetch` con estado local.

### 9.3 Contrato con el backend
- Una capa de datos con **TanStack Query** (cache, reintentos, invalidación tras mutaciones) en lugar de recargar todo a mano.
- Tipos: generar un cliente desde OpenAPI (`springdoc-openapi`) o al menos JSDoc/TypeScript para los DTOs. Hoy los nombres de campos (`yapeAmount`, `cashAmount`) están repetidos 62 veces en `next/pages/` sin tipo.
- Mostrar `code` (viewer) y usar `public_id` internamente (ver §2).
- Los `PaymentMethod` pasan a una lista de pagos `[{method, amount}]` en los formularios de venta, gasto y producto; un componente único `PaymentInput` reemplaza los formularios mixtos repetidos (`next/components/sale/SaleFormParts.jsx` es el comienzo de eso).
- El frontend filtra visualmente por rol (`lib/roles.js`), pero la verdad debe seguir en el backend.

### 9.4 Otros
- **Dos gestores a la vez:** en local se trabaja con **pnpm** (`pnpm-lock.yaml`), pero `frontend/Dockerfile` construye en Dokploy con `npm ci` sobre `package-lock.json`. Cada lockfile se actualiza por separado, así que **producción puede instalar versiones distintas a las que se prueban en local**. Hay que elegir uno y alinear el Dockerfile (con pnpm: `corepack enable && pnpm install --frozen-lockfile`) y borrar el otro lockfile. `instrucciones.md` (que dice conservar npm) corresponde a la etapa de Cloudflare y está desactualizado.
- `@zxing/browser`, `shadcn` (CLI) están en `dependencies`; mover lo que sea solo de build a `devDependencies`.
- Sin ESLint, sin Prettier, sin tests.

---

## 10. Repo e infraestructura

1. **`frontend/node_modules` está versionado: 46.348 archivos.** También `backend/target/` (105 archivos `.class`, por eso tu `git status` está lleno de `M …class`) y `frontend/dist/` (15). Hay que sacarlos del índice (`git rm -r --cached`) y agregarlos al `.gitignore`, que hoy solo ignora `.env`. Esto infla el repo y ensucia cada commit.
2. Archivos vacíos versionados: `.bashrc`, `.zshrc`, `.profile`, `.gitconfig`, `.mcp.json`, `.idea`, `.gitmodules`. Borrar.
3. `instrucciones.md` (Cloudflare Pages/Render/Neon) y `docs/migracion-dokploy-vps.md` describen **dos infraestructuras distintas**. Dejar solo la vigente (Dokploy) y archivar la otra en `docs/historico/`.
4. `README.md` y `docker-compose.yml` recomiendan **Docker local** para Postgres. Tu preferencia es Postgres nativo o la base de Dokploy; actualizar el README y dejar el compose solo para Dokploy.
5. `docker-compose.yml` usa `postgres:16` y el de Dokploy `postgres:18`: versiones distintas entre dev y prod. Igualar.
6. Credenciales de ejemplo en README y compose (`gym/gym`, `change-this-secret…`). Moverlas a `.env.example`.
7. Sin CI. Mínimo: `mvn test` + `pnpm build` en cada push.
8. Backend sin `HEALTHCHECK` en el Dockerfile ni actuator (existe un `HealthController` casero).

---

## 11. Plan por fases

**Fase 0 – Limpieza (medio día, sin riesgo)**
- `git rm -r --cached` de `node_modules`, `target`, `dist`; `.gitignore`.
- Borrar dotfiles vacíos; unificar lockfile; ordenar `docs/`; actualizar README.

**Fase 1 – Red de seguridad (antes de tocar datos)**
- Respaldo `pg_dump` de producción y restauración probada.
- Flyway con `V1__baseline.sql` y `ddl-auto=validate`; eliminar `RoleSchemaMigration`.
- Seed solo en `dev`; bootstrap de SUDO por variables de entorno.
- **Parar los borrados destructivos ya** (producto, movimiento, cliente → archivar/anular). Es un cambio chico y es el que más duele hoy; podría ir a `main` como hotfix.
- Tests de caracterización de `CashRegisterService` y `ReportService` (los números actuales son la referencia).

**Fase 2 – Modelo de datos**
- `payments` normalizado + migración + `PaymentBreakdown` único.
- FKs reales en `movements` (`sales`/`sale_items`), `ON DELETE RESTRICT`.
- Snapshots de plan en membresías; token QR al cliente.
- `Clock` Lima; `business_date`; cierre de caja congelado.
- Cada migración se valida comparando totales por día antes/después.

**Fase 3 – IDs**
- `public_id` + `code` en todas las entidades expuestas; la API usa solo `public_id`.
- Frontend `next/` muestra `code` como viewer.

**Fase 4 – Frontend**
- Extraer la lógica compartida a `features/` y adaptar ambos estilos; partir páginas por módulo; TanStack Query; cliente generado desde OpenAPI.
- Seguridad: quitar `/token`, `denyAll`, `@PreAuthorize`, `JWT_SECRET` obligatorio.

---

## 12. Decisiones que necesito de ti

1. **Anulación vs. borrado:** ¿estás de acuerdo en que ninguna venta/gasto se pueda borrar nunca, solo anular con motivo? (Es la base de todo lo demás.)
2. **Pagos:** ¿vas a necesitar más medios aparte de efectivo y Yape (Plin, tarjeta, transferencia)? Define si el enum es cerrado o una tabla.
3. **Datos de producción:** ¿cuántos datos reales hay hoy en la base de Dokploy? Determina cuánto cuidado y cuánta validación necesita la migración de la Fase 2.
4. ~~`classic/`~~ Resuelto: ambos estilos se mantienen (son una opción del usuario).
5. **IDs:** ¿PK `BIGINT` + `public_id` UUID (recomendado, menos invasivo) o UUIDv7 como PK?
6. **Hotfix:** ¿quieres que el cambio de los borrados (§1) salga primero en `main` antes de seguir con el refactor?


---

## 13. Cómo migrar la base de Dokploy sin perder datos

Principio: **la base de producción nunca se toca por primera vez desde código nuevo sin respaldo y sin ensayo.** El orden es siempre: respaldar → ensayar en una copia → aplicar en producción.

### 13.1 Antes de empezar (una sola vez)
1. **Respaldo verificado.** `pg_dump -Fc` de la base de Dokploy, guardado fuera del VPS. Restaurarlo en una base vacía y comprobar que arranca. Un respaldo que no se restauró no cuenta como respaldo.
2. **Programar respaldos automáticos** (Dokploy permite backups programados de la base) antes de cualquier cambio.
3. **Línea base de números.** Guardar, con SQL, totales por día de ingresos (efectivo/Yape), gastos, conteo de clientes, membresías activas y stock por producto. Es la regla para comprobar después de cada migración que nada cambió.

### 13.2 Ensayo en una copia
- Restaurar el respaldo en una base **aparte** (Postgres nativo local o una segunda base en Dokploy, sin Docker local) y apuntar el backend de la rama a ella.
- Aplicar ahí las migraciones y comparar con la línea base. Se repite hasta que coincida al centavo.
- Producción no se toca hasta que el ensayo pase limpio.

### 13.3 Migraciones aditivas, en pasos pequeños (patrón expandir → migrar → contraer)
Cada cambio se parte para que el sistema actual siga funcionando entre pasos:

1. **Expandir:** crear tablas y columnas nuevas (`payments`, `public_id`, `code`, snapshots, `archived_at`, `voided_at`) **sin borrar nada**. El backend viejo ignora lo nuevo.
2. **Migrar datos:** rellenar lo nuevo desde lo viejo con SQL (por ejemplo, un `MIXTO` genera 2 filas en `payments`; `EFECTIVO` y `YAPE` generan 1). Se verifica contra la línea base.
3. **Cambiar el código** para leer y escribir lo nuevo (puede convivir un tiempo escribiendo en ambos).
4. **Contraer:** solo después de semanas estables, y con otro respaldo, eliminar columnas viejas (`yape_amount`, `cash_amount`, `reference_id`).

Ventaja: hasta el paso 4 se puede volver atrás sin restaurar nada.

### 13.4 Flyway sobre una base que ya existe
Se usa `baseline`: Flyway marca el esquema actual como `V1` **sin ejecutarlo**, y solo aplica las migraciones nuevas. No recrea tablas ni borra datos. Es lo que se ensaya primero en la copia.

### 13.5 Qué cambia sin riesgo y qué no
| Cambio | Riesgo para los datos |
|--------|-----------------------|
| Archivar en vez de borrar (producto, plan, cliente); anular movimientos | **Ninguno**: son columnas nuevas y cambio de código |
| `DataInitializer` solo en dev, bootstrap por variables | Ninguno |
| Seguridad (`denyAll`, quitar `/token`, `JWT_SECRET` obligatorio) | Ninguno en datos (cerrará sesiones si cambia el secreto) |
| `public_id` + `code` | Bajo: columnas nuevas y relleno |
| `payments`, `sales`/`sale_items`, FKs reales | **Medio**: reestructura datos; requiere ensayo y comparación de totales |
| Eliminar columnas viejas | Medio: solo al final y con respaldo |

### 13.6 Ejecución en producción
- Ventana corta de mantenimiento (ya tienes el aviso de mantenimiento 1–5 a. m. hora de Perú), respaldo justo antes, desplegar, verificar contra la línea base, y recién entonces abrir.
- Plan de vuelta atrás escrito de antemano: restaurar el respaldo y desplegar el backend anterior.
- Hacerlo en tandas (una fase por ventana), no todo junto.

### 13.7 El `DataInitializer` en la práctica
Que lo borres a mano tras cada push funciona, pero mientras no lo hagas existe un usuario `sudo` con clave pública `sudo123` en producción, y si alguna vez se te pasa, queda abierto. Por eso conviene la Fase 1: no cuesta datos y quita esa tarea manual.
