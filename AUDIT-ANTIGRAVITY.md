# Informe de Auditoría Técnica — `trail-running-workout-planner`

> **Modalidad de auditoría:** Diagnóstico exclusivamente de lectura (ningún archivo de código modificado ni commit realizado).  
> **Fecha de auditoría:** 23 de diciembre de 2026.  
> **Limitación explícita de conectividad (Atlassian / Jira):** **El conector MCP de Atlassian (`trail-running-workout-planning.atlassian.net`) no está conectado en esta sesión** (solo están activos los plugins `github` y `android-cli-plugin`). Por rigor técnico, **no se consultaron en vivo los comentarios ni estados del tablero de Jira**; la trazabilidad de Jira en este informe se reconstruye exclusivamente a partir de la evidencia documental y commits en la rama remota `origin/dev` (consultada en modo lectura vía `gh api`), distinguiendo claramente qué está verificado en Git/GitHub y qué requiere validación directa en Jira.

---

## 1. Resumen Ejecutivo

- **Salud general del proyecto:**
  - **En la copia local actual (`main` @ `22ef545`):** **BAJA (Obsoleta).** El workspace clonado apunta a la rama por defecto `main`, congelada desde el **27 de agosto de 2026**, **6.893 commits por detrás de `origin/dev`**. Carece de `node_modules` y `.next` (por lo que no fue posible ejecutar `tsc`, `eslint` ni tests locales sin modificar el entorno), no tiene tests, CI, migraciones Drizzle, Supabase ni `.env.example`.
  - **En la rama real de integración (`origin/dev` @ `8a70c15`):** **MEDIA-ALTA (Evolución sólida, con riesgos operativos de gobierno y rollout).** El proyecto en `dev` cuenta con arquitectura dual SQLite/Supabase PostgreSQL, `next@16.4.6`, `zod@^4.6.7`, **1.308 archivos bajo `tests/`**, scripts de verificación integral de 6 compuertas (`verify: Tests, TS, ESLint, Build, i18n, SQLite`) y una disciplina rigurosa de handoffs documentales. Sin embargo, presenta brechas importantes: **ausencia de CI en GitHub Actions para PRs recientes** (última ejecución el 05/10/2026), **tabla privada `workout_log_gpx_acceptances` sin RLS en PostgreSQL (`0045`)**, **136 ramas remotas acumuladas** con `main` como rama por defecto desactualizada, un **PR borrador antiguo abierto (#73)** y deuda de seguridad transitiva documentada.
- **Estado de sincronización entre el código y Jira:**
  - **Workspace local (`main`) vs. Jira:** **Desincronizado críticamente.** El código local no refleja prácticamente ninguna épica ni ticket posterior al 27/08/2026 (`KAN-359` hasta `KAN-893`).
  - **Rama remota `dev` vs. referencias a Jira:** **Alta consistencia documental (verificación en vivo pendiente).** El último commit en `origin/dev` (`8a70c15`, 23/12/2026 20:47 UTC) registra formalmente el cierre de `KAN-595` (comentario Jira `15211`, transición `41`), tras `KAN-892/I1` (`15195`) y `KAN-893/I2` (`15205`). No obstante, las transiciones reales y comentarios posteriores en Jira deben confirmarse conectando el MCP de Atlassian.

### Estado del Repositorio y Git (local vs. remoto)

| Aspecto | Estado Local (`main`) | Estado Remoto (`origin/dev`) |
| --- | --- | --- |
| **HEAD** | `22ef545` (27/08/2026) | `8a70c15` (23/12/2026 20:47 UTC) |
| **Rama por defecto en GitHub** | `main` (`defaultBranchRef.name`) | `dev` concentra **todos** los PRs (#59–#88) |
| **Diferencia `main...dev`** | **0 ahead / 6.893 behind** | 6.893 commits por delante de `main` |
| **Ramas remotas** | Clon *single-branch* (solo rastrea `origin/main`) | **136 ramas remotas** (`feat/KAN-*`, `fix/KAN-*`, `h1`–`h30`, `tmp-*`) |
| **Working tree / cambios** | Limpio durante la auditoría (`nothing to commit`) | PR abierto #73 (`isDraft: true`) hacia `dev` |
| **Tests / CI** | Sin tests, sin `.github/workflows` | 1.308 archivos en `tests/`; 4 workflows históricos (sin CI general de PRs) |
| **Stack principal (`package.json`)** | `next: 16.3.2`, `zod: ^4.4.3`, `eslint: ^10.9.0`, `typescript: ^7.0.2`, `pnpm@11.24.0` | `next: 16.4.6`, `zod: ^4.6.7`, `eslint: ^9.39.2`, `typescript: ^6.0.3`, `pnpm@12.21.0`, Supabase SSR/Postgres |
| **Instalación local** | `node_modules` y `.next` **ausentes** (no se ejecutaron `tsc`/`lint`/`test`) | Reportes de operador en handoffs (`pn verify --db` PASS 6/6) |

> **Nota sobre diagnóstico de tests/lint/tipos:** No se ejecutaron `pnpm exec tsc --noEmit` ni `pnpm lint` en local porque `node_modules` y `.next` no existen en la máquina y la auditoría se realizó sin modificar archivos ni instalar dependencias.

---

## 2. Línea de Tiempo Reconstruida (Jira documentado en `dev` vs. Git)

### A. Actividad reciente en `origin/dev` (último mes — reflejo real del proyecto)

| Fecha | Ticket(s) Jira (ref. en repo/PR) | Evidencia Git / GitHub | Estado documentado / Notas |
| --- | --- | --- | --- |
| **23/12/2026** | `KAN-595` | `8a70c15` en `dev` | Cierre administrativo documentado: `HANDOFF DOCS: PASS` reportado en `38efbd6`; Jira comentario `15211`, transición `41` → **Finalizada / Listo**. |
| **18/12/2026** | `KAN-595`, `KAN-892` (I1), `KAN-893` (I2) | **PR #88** merge `73744b8` (`bbe5cfc` candidato funcional) | FC máxima observada independiente de FC fisiológica, captura asistida GPX con procedencia por métrica y recuperación de entrenos libres por ID. Postmerge `pn verify --db` PASS 6/6 (286.015 ms, Jira `15209`). **Bloqueante detectado:** `0045` PG sin RLS. |
| **16/12/2026** | `KAN-647`, `KAN-887`–`891` (`KAN-889` diferido) | **PR #87** merge `e5d8952` | Seguimiento plan-real semanal y longitudinal compartido Coach/Athlete (AC1–AC12 scoped PASS). Comentarios Jira `15187`–`15189` → **Finalizada**. `KAN-889` (digest stream RSC `1809838536`) diferido. |
| **09–10/12/2026** | `KAN-593`, `KAN-877`–`884` | **PR #86** merge `8a6a55d` | Prescripciones verticales v1 y bootstrap local persistente SQLite `0029` / PG `0043`. Comentarios Jira `15150`–`15151` → **Finalizada**. |
| **27/11/2026** | `KAN-886`, `KAN-885` | **PR #85** / **PR #84** (`556c509`) | Política TDD Harness v2 (`KAN-886`) y launcher seguro local `acceptance:dev` con SQLite desechable (`KAN-885`, Jira `15143` → **Finalizada**). |
| **20/11/2026** | Mantenimiento deps | **PR #83** (`3559370`) | Upgrade `next` / `eslint-config-next` 16.4.3 → `16.4.6` y `pnpm` 12.4.1 → `12.21.0`. Postmerge gate local de 6 compuertas marcado como **pendiente** en `current.md`. |
| **17/11/2026** | `KAN-871`, `KAN-876` | **PR #82** (`a75d8db`) | Autorización H2/allowlist para catálogo global de carreras (Jira `14791`–`14795` → **Finalizada**). |
| **07/11/2026** | `KAN-644`, `KAN-869`, `KAN-870` | **PR #81** (`a6dae55`) | Coach Operational Home con datos autorizados (H2/H3/H4A). Retienen obligaciones pre-beta: `KAN-566` (`14697`), `KAN-298` (`14698`), `KAN-567` (`14699`). |
| **27–30/10/2026** | `KAN-852`–`857` (Seguridad) | **PR #74–#78** (mergeados) + **PR #73** (Draft ABIERTO) | Baseline de auditoría (`KAN-853`: 64 avisos, 3 críticos), investigación causal (`KAN-854`), upgrade Next 16.4.3 (`KAN-855`), upgrade Zod 4.6.7 (`KAN-856`) y matriz de cierre (`KAN-857`). **PR #73 sigue abierto como borrador** con 184 commits acumulados. |

### B. Últimos 10 commits en el workspace local (`main`) — todos del 25–27 de agosto de 2026

1. `22ef545` (27/08/2026) — Actualizar rutas de importación, `WeatherIcon`, `animated-theme-toggler` y **eliminar `sqlite.db` del árbol** (permanece en historial Git).
2. `c425327` (27/08/2026) — Reorganizar funciones de distancia y renombrar `track-colors.ts` / parser GPX.
3. `e6f2e47` (27/08/2026) — Agregar `ThemeProvider` y `ThemeToggleButton`.
4. `3d19f3d` (27/08/2026) — Agregar hook `useWeatherPillStrip`.
5. `9db6639` (26/08/2026) — Ajustar espaciado en `WeatherPillStrip` y fondo en `BottomNavigationBar`.
6. `cbe9e09` (26/08/2026) — Actualizar íconos de interfaz y `lib/constants.ts`.
7. `343b0ba` (26/08/2026) — Mover `open-meteo.ts` a `service/weather/` y crear `types/weather/weather.types.ts`.
8. `26c2b30` (26/08/2026) — Agregar íconos de clima/viento/alerta.
9. `5b412ce` (25/08/2026) — Actualizar tipos de clave en `trainingLocations` y `workouts` a `string`.
10. `8599ef7` (25/08/2026) — Eliminar tipos no utilizados y ajustar `macrocycle-generator.ts`, `track-parser.ts`, `workout-resolution.ts`.

### C. Brecha de sincronización verificada
- **Desfase de rama por defecto:** El repo de GitHub mantiene `main` como rama default (`22ef545`), pero el desarrollo activo ocurre exclusivamente en `dev` (`8a70c15`). Esto causa que cualquier clon/agente sin `-b dev` audite o trabaje sobre código de hace 4 meses.
- **Trazabilidad de comentarios Jira en vivo:** Como no hay MCP de Atlassian conectado, no fue posible comprobar si existen tickets nuevos **En curso**, **Bloqueados** o **Por hacer** creados después del `23/12/2026 20:47 UTC`, ni leer el hilo completo de comentarios de `KAN-852`, `KAN-566`, `KAN-567`, `KAN-298` o `KAN-889`.

---

## 3. Hallazgos de Calidad, Seguridad y Deuda Técnica

### Prioridad CRÍTICA

1. **Desalineación extrema entre `main` (default/local) y `dev` (producción lógica)**
   - **Evidencia:** GitHub `defaultBranchRef` = `main` (`22ef545`, 27/08/2026); `dev` = `8a70c15` (23/12/2026), **+6.893 commits**. Clon local en modo *single-branch* (`remote.origin.fetch=+refs/heads/main:refs/remotes/origin/main`).
   - **Impacto:** Riesgo severo de diagnósticos erróneos, PRs contra una base obsoleta y despliegue involuntario en `main` con dependencias vulnerables (`next@16.3.2`, `zod@^4.4.3`, frente a `next@16.4.6`, `zod@^4.6.7` en `dev`).

2. **Tabla privada sin Row Level Security (RLS) en migración PostgreSQL `0045` (`origin/dev`)**
   - **Ubicación (en `origin/dev`):** `drizzle/supabase/0045_nostalgic_rictor.sql` (referenciado también en `docs/handoffs/kan-595.md`).
   - **Detalle:** Crea `workout_log_gpx_acceptances` (almacena `team_id`, `athlete_id`, `actor_user_id`, `request_digest`, `file_digest`, `result_snapshot`) **sin `ENABLE ROW LEVEL SECURITY`, sin políticas RLS ni evidencia de `REVOKE`/privilegios para roles no privilegiados**.
   - **Impacto:** **Bloqueante de rollout** hacia PostgreSQL/Supabase en producción. No implica explotación actual en SQLite local, pero impide aplicar `0045` en producción sin remediación explícita y prueba de aislamiento.

3. **Ausencia de CI automatizado en GitHub Actions para `dev` / PRs (`origin/dev`)**
   - **Ubicación (en `origin/dev`):** `.github/workflows/` contiene solo 4 workflows específicos de tickets históricos (`kan-581-focused-tdd.yml`, `kan-617-focused-tdd.yml`, `kan-617-migration-probe.yml`, `kan-619-focused-tdd.yml`). Última corrida registrada en GitHub Actions: **05/10/2026**.
   - **Impacto:** Todas las compuertas (`pn verify --db`) de PR #81–#88 son *operator-reported* (autodeclaradas localmente) y no hay protección automatizada verificada por CI en GitHub ni revisiones humanas formales en los últimos PRs.

4. **Coordenadas `lat` / `lon` invertidas en el parser GPX (local `main`)**
   - **Ubicación:** `lib/tracks/track-parser.ts:186-199` y `lib/tracks/track-parser.ts:256-257`.
   - **Detalle:** `coordinates` guarda tuplas `[lon, lat]` (líneas 186 y 199), pero `startCoordinates` y `endCoordinates` devuelven `{ lon: firstPoint[1], lat: firstPoint[0] }` (líneas 256–257), invirtiendo latitud y longitud. *(Nota: verificar si ya fue corregido en `origin/dev` tras `KAN-595`/`KAN-893`.)*

5. **Dependencias vulnerables en `main` y avisos transitivos pendientes en `dev`**
   - **Local `main`:** `package.json:32-43` fija `next: "16.3.2"` y `zod: "^4.4.3"`, ambas con CVEs/GHSAs documentados en `docs/security/kan-853-dependency-audit-baseline.md` (Next: `GHSA-2464-fhr4-w9xw`, `GHSA-673q-mjm6-r5xr`, `GHSA-p3m5-59mp-jv5r`; Zod: `GHSA-mrhx-c7xc-m3w5`).
   - **En `origin/dev`:** Las directas ya están mitigadas (`next@16.4.6`, `zod@^4.6.7`), pero siguen pendientes de triaje/resolución transitivas de `shadcn` (en `dependencies`, no `devDependencies`), `@ducanh2912/next-pwa` / `workbox-build`, y `zod@3.25.76` transitivo (ver `docs/security/kan-857-security-closure-matrix.md`).

---

### Prioridad MEDIA

6. **Bugs lógicos en `useWorkoutCard` (local `main`)**
   - **Ubicación:** `features/workouts/hooks/useWorkoutCard.ts:65-175`.
     - Líneas `65–69`: `bpmRange` ignora los parámetros `maxHr` y `restHr` y **hardcodea `{ maxHr: 190, restHr: 50 }`**, inconsistente con `bpmLimits` (línea `73`), que además incluye `t` sin usarlo en su array de dependencias (línea `74`).
     - Línea `112`: `fetchDailyWeather(-31.529822, -68.5440881, date)` **ignora `targetCoordinates`** calculado en líneas `77–90`, aunque `targetCoordinates.lat/lon` está en las dependencias del `useEffect` (línea `126`).
     - Línea `174`: `handleSaveSession = (data: LoggedWorkoutPayload) => setIsLogged(true)` descarta el payload sin persistir.
     - Líneas `143, 147, 150`: textos hardcodeados en español (`'Tiempo est.'`, `'Ritmo medio'`, `'Vel. media'`), rompiendo la internacionalización `next-intl`.

7. **Riesgos en `open-meteo.ts`: fallback silencioso de fecha, sin timeout ni validación Zod (local `main`)**
   - **Ubicación:** `service/weather/open-meteo.ts:112-259`.
   - **Detalle:** Si `dateIso` no está en `daily.time`, `idx` permanece en `0` (líneas `161–166`) mostrando el clima de **hoy** como si correspondiera a otra fecha. Falta `AbortSignal.timeout`, validación con `zod`, `timezone` está fija en `'America/Argentina/San_Juan'` (línea `140`) y las etiquetas de `interpretWmoCode` están hardcodeadas en español (líneas `33–109`).

8. **Riesgos de robustez y DoS en `track-parser.ts` (local `main`)**
   - **Ubicación:** `lib/tracks/track-parser.ts:10`, `65-66`, `81`, `132-163`.
   - **Detalle:** `Math.sqrt(1 - a)` (línea `10`) y `Math.asin(...)` (línea `81`) carecen de clamp numérico (pueden retornar `NaN`). `ramerDouglasPeucker` es recursivo sin límite de profundidad/tamaño de entrada ni cota de bytes en `fetch(trackPath)`. *(Este mismo riesgo figura como fuera de alcance de `KAN-852` en `kan-857-security-closure-matrix.md`.)*

9. **Scripts no portables en `package.json` (`origin/dev`)**
   - **Ubicación (en `origin/dev`):** `package.json` líneas `24`, `37` y `41` (`db:sqlite:check`, `db:seed:acceptance:check`, `db:seed`).
   - **Detalle:** Invocan el alias local **`pn`** en lugar de `pnpm` (ej. `"pn exec tsx ..."`), lo que rompe la ejecución en cualquier máquina o runner de CI que no tenga ese alias definido.

10. **Base de datos SQLite en historial de Git y falta de regla en `.gitignore` (local `main`)**
    - **Ubicación:** Commit `59f9c14` (agregó `sqlite.db`, 114.688 bytes) y `22ef545` (lo borró del HEAD); `.gitignore:1-56` no ignora `*.db` ni `*.sqlite*`.
    - **Impacto:** Riesgo de volver a commitear accidentalmente bases de datos locales con datos personales/sensibles. Además, `better-sqlite3: false` en `pnpm-workspace.yaml:4` puede bloquear el build nativo en instalaciones limpias.

11. **Datos personales / semi-reales en repositorio público (local `main`)**
    - **Ubicación:** `data/data.ts:32-46` (y `public/avatars/cristian.png`).
    - **Detalle:** El repositorio es público (`isPrivate: false`) y `main` expone nombre completo del autor y campos de perfil (`dni`, `birthday`, `phone`, `email`, `emergencyContact`, `emergencyPhone` con aspecto de placeholder pero vinculados al nombre real). En remoto existe la rama `chore/anonymize-demo-athlete-data`.

12. **Colisión de fechas duplicadas en datos seed (local `main`)**
    - **Ubicación:** `data/data.ts:74-85` y `db/seed.ts:86-98`.
    - **Detalle:** `weekDaysRaw` duplica las fechas `2026-08-26` a `2026-08-30` (líneas `74–78` con `workoutId` 14–16 y líneas `81–85` con `workoutId` 19–21). `db/seed.ts` construye `id: ${currentUser.id}_${d.date}` con `onConflictDoNothing()`, descartando silenciosamente los duplicados.

13. **Mala higiene de ciclo de vida de ramas y PR borrador estancado (`origin/dev`)**
    - **Evidencia:** **136 ramas remotas** (incluyendo `tmp-kan189-should-not-exist`, `tmp/KAN-617-generated-migrations`) y **PR #73** abierto como `Draft` desde el 26/10/2026 con **184 commits acumulados** y aviso explícito de *REVIEW BLOCKER*.

---

### Prioridad BAJA

14. **Archivos vacíos / placeholders y código inconcluso (local `main`)**
    - Archivos de **0 bytes**: `db/queries/users.ts`, `db/queries/workouts.ts`, `features/profile/hooks/useProfile.ts`.
    - Vistas stub sin implementar: `app/[locale]/(mobile)/plan/page.tsx:1-8` y `app/[locale]/(mobile)/stats/page.tsx:1-8`.
    - Hardcoded data y botón sin acción en `features/profile/components/SettingsTabContent.tsx:13-26` (`{/* TODO Selector de idioma y metrico/imperial */}`).
    - Otros `TODO` activos: `types/weather/weather.types.ts:1`, `29` y `features/workouts/hooks/useWorkoutCard.ts:138`.

15. **Detalles de `db/index.ts`, `db/seed.ts` y documentación (local `main`)**
    - `db/index.ts:6-9`: ruta relativa `'sqlite.db'` sin singleton `globalThis` (riesgo de múltiples handles bajo HMR).
    - `db/seed.ts:13-118`: `async function seed()` sin `await`, sin transacción, sin `sqlite.close()`, y `.catch()` no invoca `process.exit(1)`.
    - `README.md:1-75`: desactualizado respecto a `main` y a `dev` (menciona `app/(mobile)` sin `[locale]`, `lib/gpx/`, `utils/` y Supabase en un `main` que solo tiene SQLite).
    - `features/workouts/hooks/useWorkoutCard.ts:23`: prop `TrackData` en PascalCase en lugar de camelCase.
    - **Aspecto positivo:** paridad i18n en local `main` verificada (`37/37` claves alineadas en `messages/es.json` y `messages/en.json`), sin `any` ni secretos hardcodeados detectados en el árbol local.

16. **Riesgo de costos de entrada / validación no acotada en `origin/dev`**
    - Documentado en `docs/security/kan-857-security-closure-matrix.md`: `weeklyPattern` (`JSON.parse` antes del límite de dominio 3–7 días), selección masiva `athleteProfileId`, y `parseTrackFromUrl` sin límites de tamaño/recursión. También queda anotada en `kan-644` / `kan-871` la observación `createTrainingGoal fixed-Team risk`.

---

## 4. Plan de Acción Recomendado (Próximos 3 Pasos)

1. **Alinear el entorno base (Git + Jira en vivo) y definir la estrategia de `main` vs. `dev`**
   - **Acción:** Conectar el MCP de Atlassian para contrastar los tableros en vivo (tickets `En curso`, `Bloqueados` y `Por hacer`), actualizar este workspace para seguir la rama real `origin/dev` (en vez de `main` @ `22ef545`), evaluar si `dev` debe promoverse a `main` o cambiar la rama por defecto en GitHub, cerrar/archivar el **PR borrador #73** si su evidencia ya fue absorbida en `PR #75`, y depurar ramas temporales (`tmp-*`).
   - **Jira asociado:** **Falta crear un issue específico** de higiene de ramas/CI base (y conciliar el estado vivo de `KAN-852`).

2. **Remediar el bloqueante RLS de PostgreSQL `0045` y asegurar CI automatizado en `dev`**
   - **Acción:** Antes de habilitar cualquier rollout a PostgreSQL/Supabase, añadir `ENABLE ROW LEVEL SECURITY`, políticas restrictivas y verificación con roles no privilegiados sobre `workout_log_gpx_acceptances` (`drizzle/supabase/0045_nostalgic_rictor.sql`). En paralelo, crear un workflow general de GitHub Actions para PRs a `dev` que ejecute `pnpm lint`, `pnpm tsc`, `pnpm i18n:check`, `pnpm test` y `pnpm docs:handoff:check`, reemplazando el alias personal `pn` por `pnpm` en `package.json` de `dev` (líneas `24`, `37`, `41`).
   - **Jira asociado:** **Crear ticket nuevo de remediación PG RLS (derivado del cierre de `KAN-595`)** y vincular con las compuertas pre-beta existentes **`KAN-566`**, **`KAN-567`** y **`KAN-298`**.

3. **Cerrar el backlog de seguridad y validar correcciones de bugs heredados en `dev`**
   - **Acción:** Reconciliar formalmente los riesgos residuales de `KAN-852` / `KAN-857` (triaje de transitivas de `shadcn` — evaluar moverlo a `devDependencies` —, `zod@3.25.76` transitivo, `next-pwa`/`workbox-build`, límites de `weeklyPattern` y `parseTrackFromUrl`) y confirmar en `dev` el postmerge gate pendiente del **PR #83** (`next@16.4.6` / `pnpm@12.21.0`). En caso de mantener `main`, backportear o reemplazar con `dev` para eliminar los bugs verificados (`track-parser.ts` lat/lon invertidas, `useWorkoutCard.ts` hardcode de `maxHr/restHr` y coordenadas, `open-meteo.ts` fallback a hoy, `data/data.ts` fechas duplicadas y datos personales).
   - **Jira asociado:** **`KAN-852`** (cierre/disposición de riesgos residuales de **`KAN-857`**), y verificar si **`KAN-889`** (stream digest RSC) y el riesgo `createTrainingGoal` necesitan priorización antes de beta (**`KAN-567`**).
