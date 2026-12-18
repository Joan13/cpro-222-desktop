# Plan d'implémentation — Yambi Desktop

**Projet** : `cpro-222-desktop`  
**Application** : **Yambi** (Version Desktop — approche modulaire et évolutive)  
**Stack** : Tauri v2 + React 19 + TypeScript + Vite + Tailwind CSS + Framer Motion + Redux Toolkit (`redux-persist`) + SQLite (`@tauri-apps/plugin-sql`)  
**Cibles** : macOS (`.dmg`) & Windows (`.exe` NSIS / `.msi`)  
**Référence métier & API** : Projet mobile Yambi (`/Users/joanmigani/Documents/Projects/ReactNative/cpro-222`) — mêmes APIs backend (`https://server.yambi.net` et `wss://server.yambi.net`).  
**Philosophie** :
- **Évolutive** : Construire la fondation complète de **Yambi Desktop** capable d'accueillir progressivement **Business** (Phase initiale), puis **Chat**, **Events**, **Marketplace**, **Calls**, etc., sans refonte structurelle.
- **Offline-first** : Base SQLite locale `assemble.db` (mode WAL) comme source de vérité métier locale + synchronisation bidirectionnelle temps réel & différée.

---

## 0. Prérequis machine avant le premier `tauri dev`

> **Note** : Node.js (`v26`) et npm sont déjà installés. Si Rust (`rustup` / `cargo`) n'est pas encore installé sur la machine :

### Sur macOS (développement)
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```
Puis vérifier :
```bash
cd /Users/joanmigani/Documents/Projects/ReactJS/cpro-222-desktop
npm run tauri dev
```

### Sur Windows (build / déploiement)
1. Installer **Visual Studio Build Tools** (charge de travail *Desktop development with C++*).
2. Installer **Rust** via `rustup-init.exe`.
3. WebView2 est préinstallé sur Windows 10/11 (inclus automatiquement par l'installeur NSIS de Tauri si absent).

---

## 1. Architecture cible du projet

```text
cpro-222-desktop/
├── src-tauri/
│   ├── Cargo.toml                      # tauri v2, tauri-plugin-sql (sqlite), tauri-plugin-log
│   ├── tauri.conf.json                 # productName: "Yambi", title: "Yambi", identifier: net.yambi.desktop
│   ├── capabilities/default.json       # permissions core:default, sql:default
│   └── src/
│       ├── lib.rs                      # Enregistrement plugins + commandes Rust natives (imprimante, backup)
│       └── main.rs
├── src/
│   ├── config/
│   │   └── env.ts                      # remote_host, remote_host_web_socket, clés SMS OTP (VITE_*)
│   ├── types/
│   │   └── types.ts                    # Types partagés alignés avec Yambi Mobile (TUser, TBusiness, TItem, etc.)
│   ├── db/
│   │   ├── client.ts                   # Connexion singleton SQLite -> assemble.db (WAL + foreign_keys)
│   │   ├── migrations.ts               # Migrations versionnées des tables Business + Outbox (+ prêt pour Chat/Events)
│   │   └── repositories/               # Accès typés : authRepo, businessRepo, articlesRepo, salesRepo, syncRepo...
│   ├── store/                          # Redux & Redux Toolkit (miroir de l'architecture mobile)
│   │   ├── app/
│   │   │   ├── store.ts                # configureStore + redux-persist (whitelist: persisted_app, user_data, app_theme)
│   │   │   └── hooks.ts                # useAppDispatch, useAppSelector
│   │   └── reducers/
│   │       ├── appSlice.ts             # Store global non-persisté (UI, connexion, sync, modals, panier actif, filtres)
│   │       ├── persistedAppSlice.ts    # Store persisté (langApp, activeBusinessId, activeSalesPointId, préférences UI, badges)
│   │       ├── userSlice.ts            # Profil utilisateur connecté (TUser — persisté + synchro assemble.db)
│   │       └── themeSlice.ts           # Thème actif (light/dark/tokens Yambi — persisté)
│   ├── services/
│   │   ├── api.ts                      # Client Axios (https://server.yambi.net) + intercepteurs
│   │   ├── socket.ts                   # Client Socket.IO (wss://server.yambi.net)
│   │   ├── authService.ts              # Check phone, SMS OTP, signup/oauth + hydratation SQLite (miroir authSyncService.ts)
│   │   └── syncEngine.ts               # Moteur offline-first : file sync_outbox + pull incrémental
│   ├── lang/
│   │   ├── i18n.ts                     # i18next + react-i18next
│   │   └── locales/*.json              # Les 23 langues importées de cpro-222/src/lang/locales/ (aucun texte en dur)
│   ├── components/
│   │   ├── ui/                         # Composants réutilisables (Button, Input, OtpInput, Modal, Badge, Card, EmptyState)
│   │   └── motion/                     # Presets Framer Motion (FadeSlide, PageTransition, ModalSpring, ListStagger)
│   ├── layouts/
│   │   └── DesktopShell.tsx            # Architecture évolutive : Navigation Rail + Left Context Panel + Main Area
│   ├── modules/
│   │   └── registry.ts                 # Registre des modules Yambi (Business actif en v1 ; Chat, Events prêts à brancher)
│   ├── pages/
│   │   ├── auth/
│   │   │   └── SignInPage.tsx          # Flux centré & responsive : Phone -> OTP 6 chiffres -> Identité/@username -> Sync
│   │   ├── home/
│   │   │   └── HomeDashboardPage.tsx   # Page d'accueil évolutive (widgets clés Business en v1, extensible Chat/Events)
│   │   └── business/
│   │       ├── PosCheckoutPage.tsx         # Caisse / Vente rapide (panier, code-barres, encaissement)
│   │       ├── BusinessesPage.tsx          # Sélection / création / édition Business & Points de vente
│   │       ├── ArticlesPage.tsx            # Catalogue articles, prix, stock magasin & entrepôt
│   │       ├── InventoryMovementsPage.tsx  # Réapprovisionnement, transferts, historique
│   │       ├── SalesHistoryPage.tsx        # Historique ventes, détails, remboursements, reçus
│   │       ├── ReservationsPage.tsx        # Réservations, acomptes, conversion en vente
│   │       ├── ExpensesPage.tsx            # Dépenses liées au Business / Point de vente
│   │       ├── StaffPage.tsx               # Gestion des opérateurs / caissiers (BusinessUsers)
│   │       └── ReportsPage.tsx             # Graphiques CA, marges, alertes stock, rapport Z
│   └── App.tsx
```

---

## 2. State Management — Redux Toolkit (`app` & `persisted_app`)

Architecture alignée sur `cpro-222/src/store/` (Mobile), adaptée au Desktop avec `redux-persist` (`localStorage` pour les préférences et états légers, tandis que les données volumineuses et transactionnelles résident dans `assemble.db`) :

| Slice | Nom dans le store | Persisté | Responsabilités |
| :--- | :--- | :---: | :--- |
| `appSlice.ts` | `app` | Non | État global volatil : `loading`, `connected` (online/offline), `socketConnected`, `syncPendingCount`, `isSyncing`, `activeModule` (`'home' \| 'business' \| 'chat' \| 'events'`), `modalApp`, recherches actives (`text_business_search`, `search_yambi_text`), panier POS courant, futures données temps réel (typing, appels). |
| `persistedAppSlice.ts` | `persisted_app` | **Oui** | Préférences et états persistés : `langApp`, `theme_set`, `activeBusinessId`, `activeSalesPointId`, `sidebarCollapsed`, `app_description` (options Business/POS et futures options Chat), `business_badge`, `business_subscriptions`, futurs `chatDrafts` / `global_chat_settings`. |
| `userSlice.ts` | `user_data` | **Oui** | Profil utilisateur connecté (`TUser` : `user_id`, `user_names`, `username`, `phone_number`, `user_profile`, `country`, `auth_providers`, etc.), synchronisé avec la table `user_data` de `assemble.db`. |
| `themeSlice.ts` | `app_theme` | **Oui** | Thème visuel actif (`dark`, `name`, palette `colors` alignée avec Yambi). |

---

## 3. Design & Expérience Utilisateur (Framer Motion)

### A. Processus de Sign-In & OTP (Centré & Responsive)
- **Mise en page** : Carte élégante centrée verticalement et horizontalement sur un fond épuré aux accents Yambi, responsive de `360px` jusqu'aux grands écrans Desktop (`1920px+`).
- **Animations (`framer-motion`)** : `AnimatePresence` avec transitions horizontales fluides entre les étapes, micro-animations de focus/shake en cas d'erreur OTP, progression fluide de l'étape de synchronisation.
- **Étapes (calquées sur `cpro-222/src/pages/signup/Signup.tsx`)** :
  1. **Étape 0 — Téléphone** : Sélecteur d'indicatif pays (avec drapeau & recherche) + saisie du numéro formaté (`libphonenumber-js`) + bouton d'envoi du code (et emplacement extensible pour OAuth Google si activé).
  2. **Étape 1 — Vérification OTP (6 chiffres)** : 6 cases individuelles avec auto-focus, support du copier-coller, validation automatique au 6e chiffre, compte à rebours de renvoi SMS (`resend`), et vérification en arrière-plan de l'existence du compte (`/yambi/API/check_phone_number` + fallback `/yambi/API/fetch_user_data`).
  3. **Étape 2 — Identité (`Nom` & `@username`)** : Pré-rempli automatiquement si l'utilisateur existe déjà sur Yambi ; validation en temps réel de la disponibilité du `@username` pour un nouveau compte.
  4. **Étape 3 — Connexion & Hydratation** : Appel `/yambi/API/signup`, sauvegarde transactionnelle dans `assemble.db` + dispatch Redux (`user_data`, `persisted_app`), barre de progression fluide, puis entrée animée dans l'application.

### B. Home Page & Shell Desktop évolutif (Left Panel + Main Part)
Architecture en **3 zones harmonieuses** (standard des apps Desktop modernes comme Slack, Discord, Telegram Desktop, Linear), prête à accueillir **Chat**, **Events**, **Business**, etc. :

1. **Navigation Rail (extrême gauche — ~68px)** :
   - Logo Yambi en haut.
   - Icônes des **modules Yambi** (pilotés par `modules/registry.ts`) avec indicateur actif animé (`motion.div` + `layoutId`) et badges de notification :
     - **v1 actifs** : `Accueil` (Vue synthétique) et `Business`.
     - **v2+ prêts à activer** : `Chat`, `Événements`, `Marketplace`, `Appels`.
   - En bas du rail : indicateur **Online / Offline & Sync**, bascule **Thème (Clair/Sombre)**, **Paramètres**, et **Avatar utilisateur**.
2. **Left Context Panel (panneau gauche secondaire — ~250px, pliable)** :
   - Son contenu change dynamiquement selon le module actif (transition `AnimatePresence`) :
     - Sur **Accueil / Business** : sélecteur de Business actif + Point de vente actif, puis navigation claire des sous-sections Business (Tableau de bord, Caisse POS, Articles & Stock, Ventes, Réservations, Mouvements, Dépenses, Équipe, Rapports).
     - *Plus tard sur **Chat*** : barre de recherche + liste des conversations / groupes.
     - *Plus tard sur **Events*** : mini-calendrier + filtres (À venir, Mes événements, Invitations).
3. **Main Part (zone principale à droite — fluide)** :
   - **Header contextuel** : fil d'Ariane / titre, recherche rapide, actions principales de la page, statut de synchronisation cliquable (`sync_outbox`).
   - **Contenu principal** :
     - Sur la **Home Page** : tableau de bord évolutif en grille modulaire (*bento / cards*) — en v1 : KPIs du jour (CA, ventes, stock bas, réservations en attente), accès rapide à la Caisse & derniers mouvements ; plus tard : widgets récents Chat & prochains Events côte à côte.
     - Sur chaque vue Business : interface dédiée optimisée pour le clavier, la souris et les écrans larges.

---

## 4. Schéma de base de données locale SQLite (`assemble.db`)

À l'ouverture de `sqlite:assemble.db` dans `src/db/client.ts`, exécuter systématiquement :
```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
```

### Tables alignées 1:1 avec les modèles Realm de Yambi Mobile

| Table SQLite | Modèle Realm Mobile | Clé primaire | Rôle |
| :--- | :--- | :--- | :--- |
| `user_data` | `UserData` | `user_id` | Profil utilisateur connecté (permet l'ouverture 100% offline) |
| `businesses` | `UserBusinesses` | `_id` | Entreprises de l'utilisateur (nom, devise, logo, adresse, taxes) |
| `sells_points` | `UserSellsPoints` | `_id` | Points de vente rattachés à un `business_id` (TVA, adresse) |
| `business_users` | `BusinessUsers` | `_id` | Caissiers / opérateurs et niveaux de permission (`level`) |
| `business_articles` | `UserBusinessArticles` | `_id` | Articles, stock magasin (`items_number_stock`), entrepôt (`items_number_warehouse`), alertes, remises |
| `item_prices` | `ItemPrices` | `_id` | Prix d'achat/vente gros & détail + devise (`item_id`) |
| `business_items_sale` | `BusinessItemsSale` | `_id` | Ventes effectuées (`sale_operator`, `type_sale`, `uploaded`) |
| `payments` | `Payments` | `_id` | Paiements (`sale_id`, `reservation_id`, `payment_method`, `payment_status`, `uploaded`) |
| `reservations` | `Reservations` | `_id` | Réservations clients (statuts `1..5`, acompte, reste à payer) |
| `inventory_movements` | `InventoryMovementTracking` | `_id` | Mouvements d'inventaire (`movement_type`, quantités avant/après) |
| `expenses` | `Expenses` | `_id` | Dépenses du business / point de vente |
| `business_catalogs` | `BusinessCatalogs` | `_id` | Catalogues produits configurés |
| `sync_outbox` | *(nouveau — Desktop)* | `id` (AUTOINCREMENT) | File d'attente offline persistante (`entity_type`, `entity_id`, `event_name`, `payload_json`, `attempts`, `status`, `last_error`) |
| `app_meta` | *(nouveau — Desktop)* | `key` | Version des migrations, métadonnées locales et configuration périphériques |

> **Génération des `_id` offline** : génération d'identifiants compatibles MongoDB ObjectId (24 caractères hexadécimaux) côté client afin de garantir l'idempotence lors de la synchronisation serveur.

---

## 5. Plan d'implémentation par phases

### Phase 1 — Fondation Frontend, Redux Toolkit, Framer Motion, SQLite (`assemble.db`) & i18n
**Objectif** : Mettre en place une base solide, propre et typée avant de coder les écrans.
1. Mettre à jour `src-tauri/tauri.conf.json` (`title: "Yambi"`, `productName: "Yambi"`).
2. Installer les dépendances frontend :
   - **UI & Animations** : `tailwindcss`, `@tailwindcss/vite`, `framer-motion`, `lucide-react`, `react-router-dom`
   - **State Management** : `@reduxjs/toolkit`, `react-redux`, `redux-persist`
   - **Réseau & Utilitaires** : `axios`, `socket.io-client`, `i18next`, `react-i18next`, `libphonenumber-js`, `luxon`, `@types/luxon`
3. Configurer le store Redux (`store.ts`, `hooks.ts`, `appSlice.ts`, `persistedAppSlice.ts`, `userSlice.ts`, `themeSlice.ts`) avec `PersistGate`.
4. Implémenter `src/db/client.ts` (connexion à `sqlite:assemble.db` + fallback propre en mode navigateur `vite dev` si besoin) et `src/db/migrations.ts` (création des tables + index sur `business_id`, `sales_point_id`, `item_id`, `createdAt`, `uploaded`).
5. Importer les **23 fichiers de traduction** depuis `cpro-222/src/lang/locales/*.json` dans `src/lang/locales/` et configurer `i18next` relié à `persisted_app.langApp`.
   - **Règle stricte** : aucun texte visible en dur dans les composants ; toute nouvelle chaîne Desktop doit être ajoutée dans les 23 langues.
6. Configurer `src/services/api.ts` (`https://server.yambi.net`) et `src/services/socket.ts` (`wss://server.yambi.net`).

---

### Phase 2 — Authentification Sign-In + OTP & Bootstrap Offline
**Objectif** : Reproduire fidèlement le flux Sign-In + OTP de Yambi Mobile avec une expérience Desktop centrée, animée et 100% fonctionnelle hors-ligne après la première connexion.
1. Créer `SignInPage.tsx` (design centré, responsive, transitions Framer Motion entre étapes) :
   - **Étape 0** : Sélecteur pays + numéro de téléphone + validation `libphonenumber-js`.
   - **Étape 1** : Envoi SMS OTP + composant `OtpInput` (6 cases, collage, auto-submit, shake sur erreur, renvoi avec timer) + lookup silencieux `/yambi/API/check_phone_number` (fallback `/yambi/API/fetch_user_data`).
   - **Étape 2** : Confirmation identité (`user_names`, `@username` avec check disponibilité en temps réel).
   - **Étape 3** : Appel `/yambi/API/signup` et hydratation transactionnelle dans `assemble.db` (`syncAuthPayloadToSqlite`) + mise à jour Redux (`updateUser`).
2. **Démarrage 100% offline** : au lancement, si `user_data` est présent dans `assemble.db` / Redux persisté, ouvrir directement Yambi Desktop sans bloquer sur le réseau, puis lancer la synchronisation silencieuse dès le retour d'internet.
3. **Déconnexion sécurisée** : vérifier `sync_outbox` et avertir l'utilisateur si des opérations locales ne sont pas encore synchronisées avant de purger la session.

---

### Phase 3 — Shell Desktop évolutif & Home Page
**Objectif** : Construire la coque principale de **Yambi Desktop** (Left Rail + Contextual Left Panel + Main Part) et une Home Page intuitive et évolutive.
1. Créer `modules/registry.ts` pour déclarer les modules Yambi (`home`, `business`, et les emplacements préparés pour `chat`, `events`, etc.).
2. Construire `DesktopShell.tsx` avec Framer Motion :
   - Rail de navigation à gauche (indicateur animé `layoutId`, badges, statut réseau/sync, thème clair/sombre, avatar).
   - Panneau contextuel gauche pliable (sélecteur Business / Point de vente + menu Business en v1).
   - Zone principale à droite avec header contextuel et transitions de pages fluides.
3. Construire `HomeDashboardPage.tsx` :
   - Vue d'accueil modulaire affichant les informations importantes (salutation utilisateur, KPIs du Business actif, ventes récentes, alertes de stock bas, accès rapides).
   - Architecture en widgets/sections prête à intégrer des aperçus **Chat** et **Events** dans les prochaines versions.
4. Raccourcis clavier globaux (`Cmd/Ctrl + K` recherche rapide, `F1` nouvelle vente, `F2` recherche article, `F4` encaisser, `Esc` fermer/annuler).

---

### Phase 4 — Module Business : Caisse POS & Synchronisation Temps Réel / Offline
**Objectif** : Permettre des ventes rapides et fiables, même sans connexion internet.
1. **Écran `PosCheckoutPage.tsx` (2 colonnes)** :
   - **Gauche** : recherche instantanée + support **lecteur code-barres USB**, filtres par catégorie, grille produits (photo, prix détail/gros, stock restant, alerte stock bas).
   - **Droite** : panier animé (`framer-motion`), quantités `+/-`, bascule détail/gros, remises, client optionnel (`buyer_name` / `buyer_phone`), calcul total + rendu monnaie, modes de paiement (`Cash`, `Mobile Money`, `Carte`, `Crédit/Réservation`).
2. **Transaction atomique locale dans `assemble.db`** :
   - Insertion dans `business_items_sale` (`uploaded = 0`) + `payments` (`uploaded = 0`).
   - Décrémentation de `items_number_stock` dans `business_articles` + trace dans `inventory_movements`.
   - Enfilage dans `sync_outbox` (`newSales`, `newPayments`, `newItems`).
3. **Moteur `syncEngine.ts`** :
   - En ligne : émission Socket.IO immédiate + passage à `uploaded = 1` sur confirmation.
   - Hors-ligne : conservation dans `sync_outbox` et reprise automatique avec backoff exponentiel dès le retour réseau.

---

### Phase 5 — Module Business complet (Entreprises, Articles, Stock, Réservations, Dépenses, Équipe)
**Objectif** : Couvrir l'ensemble de la gestion quotidienne Business sur Desktop.
1. **Entreprises & Points de vente** (`/yambi/API/new_business`, `/yambi/API/edit_business`, `/yambi/API/new_sells_point`, `/yambi/API/edit_sales_point`, `/yambi/API/upload_business_logo`).
2. **Articles & Prix** : table filtrable/triable, création/édition (`business_articles` + `item_prices`), upload images (`/yambi/API/upload_item_image`), seuils `alert_low_stock`, remises datées, variantes.
3. **Inventaire & Réapprovisionnement** : mouvements magasin/entrepôt (`/yambi/API/add_inventory_movement`, `/yambi/API/view_inventory_movement_history`).
4. **Réservations** : suivi acomptes (`deposit_amount` / `remaining_amount`), statuts `1..5`, conversion en vente (`newReservations`, `newPayments`, `/yambi/API/get_reservations`).
5. **Dépenses** : saisie et suivi par Business / Point de vente (`expenses`).
6. **Équipe & Rôles** : gestion `business_users` (`/yambi/API/new_business_user`, `/yambi/API/edit_business_user`) et contrôle d'accès UI selon `level`.

---

### Phase 6 — Rapports, Statistiques & Clôture
**Objectif** : Exploiter SQLite (`assemble.db`) pour des analyses instantanées même hors-ligne.
1. **Rapports (`ReportsPage.tsx`)** : CA, nombre de ventes, panier moyen, marge estimée, dépenses, résultat net ; filtres par période, point de vente et opérateur.
2. **Alertes** : stock bas (`items_number_stock <= alert_low_stock`) et dates d'expiration proches.
3. **Rapport Z (Clôture journalière)** : synthèse par mode de paiement + export CSV / PDF imprimable.

---

### Phase 7 — Fonctions Natives (Rust) & Packaging macOS / Windows
**Objectif** : Finaliser la qualité Desktop et livrer les installeurs.
1. **Impression reçus** : impression standard HTML/PDF + commande Rust ESC/POS pour imprimantes thermiques (58mm/80mm) & tiroir-caisse.
2. **Backup & Restauration de `assemble.db`** : sauvegarde automatique quotidienne (rotation 7 jours) + export/import manuel.
3. **Mises à jour & Builds** : `tauri-plugin-updater`, builds macOS (`.dmg`) et Windows (`.exe` NSIS / `.msi`).

---

## 6. Feuille de route évolutive (post-v1 Business)

Grâce au **Navigation Rail**, au **Registre de modules** et au store **Redux (`app` + `persisted_app`)**, l'ajout des futurs modules Yambi Desktop se fera par simple branchement :
- **Module Chat** : tables messages/conversations dans `assemble.db`, liste des discussions dans le *Left Context Panel*, fil de conversation dans le *Main Part*.
- **Module Events** : calendrier & filtres dans le *Left Context Panel*, détail/création d'événements dans le *Main Part*, rappels sur la Home Page.
- **Autres modules** : Appels, Marketplace, Administration.

---

## 7. Checklist de vérification avant mise en production

- [ ] **Sign-In & OTP** : test compte existant (pré-remplissage nom/@username) + nouveau compte + hydratation `assemble.db`.
- [ ] **Test Offline complet** : couper internet -> lancer Yambi -> faire 5 ventes + 1 réservation + 1 dépense -> relancer l'app -> vérifier `assemble.db` -> rétablir internet -> vérifier vidage `sync_outbox` et apparition sur **Yambi Mobile**.
- [ ] **Test Coupure brutale** : fermeture forcée pendant des opérations -> relance -> intégrité `assemble.db` (mode WAL).
- [ ] **Test Multi-caissiers / Permissions** : vérifier les restrictions par `level` (`business_users`).
- [ ] **Test i18n & Thème** : basculer langue (FR/EN/autres) et thème clair/sombre sans aucun texte en dur.
- [ ] **Test Builds macOS & Windows** : installation propre `.dmg` et `.exe`/`.msi`.
