# Plateforme d'assistance à distance pour Android (MVP)

Alternative à AnyDesk axée Android, avec consentement explicite obligatoire à
chaque étape. Composée de 4 parties :

- `backend/` — NestJS : auth, gestion des appareils, codes de pairing,
  identifiants TURN temporaires, signalisation WebSocket.
- `android-app/` — Kotlin : app installée sur l'appareil contrôlé (capture
  d'écran MediaProjection + WebRTC, contrôle tactile optionnel via
  Accessibility Service).
- `web-client/` — React : interface pour se connecter à un appareil via son
  identifiant et visualiser/contrôler son écran.
- `turn-server/` — configuration coturn (STUN/TURN) pour la traversée NAT.

## Démarrage rapide (backend + infra)

```bash
cd remote-access-platform
cp backend/.env.example backend/.env
# éditer backend/.env : secrets JWT, TURN_SECRET (doit matcher turn-server/turnserver.conf)
docker compose up -d
```

## App Android

Ouvrir `android-app/` dans Android Studio (Hedgehog ou plus récent). Adapter
`app/src/main/res/values/strings.xml` (`signaling_url`, `backend_base_url`)
avant de builder.

## Client web

```bash
cd web-client
npm install
cp .env.example .env   # VITE_SIGNALING_URL, VITE_BACKEND_URL
npm run dev
```

## Ce qui manque pour aller au-delà du MVP

- Écrans de login/inscription côté web et Android (le flux d'auth backend
  existe déjà, l'UI n'est pas branchée dans ce MVP).
- Passage du registre de connexions WebSocket (`ConnectionRegistry`) à un
  pub/sub Redis pour supporter plusieurs instances backend.
- Validation stricte du `deviceToken` dans `SignalingGateway.onRegisterDevice`
  (actuellement signalé en commentaire, à implémenter avant toute mise en
  production).
- Tests automatisés (aucun test n'est inclus dans ce squelette).
- Publication Play Store : prévoir la déclaration "remote assistance" et la
  politique de confidentialité associée aux permissions Accessibility Service.
