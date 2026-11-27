# Game Script Writer

Offline webová aplikace pro psaní a organizaci scénářů menších indie her (primárně pokračování
Cactus McCoy): postavy, typy nepřátel, skupiny (rodiny, gangy, strany…), místa, trasy, předměty, časová osa, příběh
Oblast → Level → Scéna (intro/outro, výzvy, poklady, boss, cutscény, dialogy), poznámky,
myšlenkové mapy s popsanými vztahy a soubory (obrázky, videa).

## Příkazy
- `npm run dev` – server (tsx watch, 127.0.0.1:5170) + Vite (127.0.0.1:5173, proxy `/api`)
- `npm run build` + `npm start` – jeden proces, server servíruje `client/dist`
- `npm run typecheck` – tsc ve všech workspaces (hlavní brána)
- `npm test` – vitest nad `shared/src/**/*.test.ts`

## Struktura (npm workspaces)
- `shared/src/` – čistá logika bez frameworku: `schema.ts` (zod schéma = jediný zdroj pravdy
  o project.json, typy přes `z.infer`), `factory.ts`, `references.ts` (findUsages, removeEntity),
  `wizard.ts` (průvodce), `migrate.ts`, `slug.ts`. Importuje se relativní cestou s `.ts`.
- `server/src/` – Express 5: `storage.ts` (atomický zápis, `.bak`, kontrola `revision` → 409,
  smazané soubory do `assets/.trash`), `app.ts` (REST API, multer upload).
- `client/src/` – React 19 + react-router + zustand + @xyflow/react + dnd-kit, SCSS Modules,
  tokeny jako CSS proměnné v `styles/global.scss`.
  - `store/projectStore.ts` – stav projektu, undo/redo (snapshoty, slučování psaní přes mergeKey),
    autosave (debounce 1 s).
  - `components/` – sdílené prvky (ListDetail, EntityEditor, SortableList, AssetPicker…).
  - `sections/` – jednotlivé sekce editoru; `sections/maps/` myšlenkové mapy.

## Konvence
- Identifikátory, soubory, složky anglicky; komentáře česky; UI anglicky.
- Každé id je náhodné a unikátní v celém projektu – úklid odkazů jde podle id.
- Nové pole v modelu: schéma v `shared/src/schema.ts`, výchozí hodnota ve `factory.ts`,
  odkazy v `findUsages` + `cleanReferences`; při nekompatibilní změně zvýšit `SCHEMA_VERSION`
  a přidat krok do `migrate.ts`.
- Úpravy dat jen přes `useProjectStore.getState().update(recipe, mergeKey?)` / `patchEntity`.
- Vztahy (relations) jsou data projektu; mapa ukládá uzly (karta/zóna objektu, poznámka, oblast),
  jejich polohu, velikost a barvu a spojnice s poznámkami/oblastmi (`links`).
- Mapy po vzoru ER diagramů: geometrie a vnoření jsou čisté funkce v `shared/src/mapLayout.ts`.
  Oblast (boundary) je jen vizuální; vložení objektu do zónové karty = vztah `type: 'partOf'`.
  `reconcilePartOf` spravuje jen partOf vazby k objektům zobrazeným na dané mapě jako zóna; volá se
  po každé změně rozložení přes `editMapLayout` (MapCanvas.tsx) ve stejném kroku historie.
- Barvy map jsou klíče palety (`MAP_COLORS`), skutečné barvy v `client/src/lib/mapColors.ts`.
- Jen zavedené npm balíčky; po instalaci `npm audit`.

## Pasti
- Uvnitř `*.module.scss` se globální třídy (`.input`, `.btn`) musí psát přes `:global(...)`.
- `Field` obaluje prvek do `<label>` – pro skupiny tlačítek/čipů použij `group`, jinak klik na
  popisek "klikne" na první tlačítko.
- Server poslouchá jen na 127.0.0.1 a nemá autentizaci – nevystavovat do sítě.
