# Rapport de Révision — Traduction Française MAESTRO v6.5.1

> **Status**: draft — 2026-06-07; factual audit corrections applied 2026-06-08
> **Audience**: réviseur fr-CA, responsable contenu, mainteneur MAESTRO
> **Loading model**: browse-first
> **Verification path**: `node scripts/i18n/audit.js --strict`; provenance inspectée dans `data/cartridges/sec*/`; release gate par `node scripts/i18n/audit.js --release`

**Date:** 7 juin 2026
**Adressé à:** Réviseur professionnel — Français québécois (fr-CA)
**Objet:** Validation de la qualité pédagogique des traductions automatisées

---

## Résumé Exécutif

Le système MAESTRO (tuteur Socratique pour préparation CST) contient **47 cartouches pédagogiques** (20 Sec 3 + 27 Sec 4) avec contenu français structurellement complet, mais encore en état brouillon jusqu'à révision humaine.

**État actuel:**
- ✅ Toutes 47 cartouches ont des champs FR structurellement valides (audit strict: 0 erreurs)
- ❌ **Aucune traduction n'est marquée `reviewed: true`** — toutes sont en attente de révision humaine
- Provenance: sources mixtes (`hermes`, `codex-draft`, `llm:deepseek-chat`, `llm:hermes-deepseek-chat`, et entrées historiques DeepSeek Pro). Les entrées DeepSeek Pro sont un fait de provenance historique, pas un modèle autorisé pour les prochains lots.
- Règle actuelle: toute nouvelle traduction DeepSeek directe doit utiliser `deepseek-v4-flash` seulement, avec thinking désactivé.
- Réviseur requis: **1 professeur de mathématiques québécois** confirmant qualité pédagogique + convention fr-CA

---

## Contexte Technique

### Architecture
- **Backend:** Node.js/Express sur port 3001
- **Cartouches:** JSON auto-découvertes depuis `data/cartridges/{sec3,sec4}/`
- **Champs bilingues:** environ 41 à 79 éléments auditables par cartouche selon `scripts/i18n/lib.js` (2479 éléments translatables mesurés dans les 47 cartouches)
- **Stockage i18n:** Provenance stockée par champ (`source`, `reviewed: boolean`)
- **Validation:** `node scripts/i18n/audit.js --strict` (0 défauts rapportés; 47 cartouches encore `fr_complete:false`)

### Pipeline de Traduction
```
1. node scripts/i18n/migrate.js --write     # Migration one-shot (complète)
2. node scripts/i18n/audit.js               # Baseline (47/47 shape-clean)
3. node scripts/i18n/translate.js --batch   # Remplissage auto via Hermes ou fournisseur configuré
4. node scripts/i18n/audit.js --strict      # Porte de qualité (shape-clean seulement)
5. [HUMAIN] Révision pédagogique + marquage reviewed:true
6. [SCRIPT] node scripts/i18n/audit.js --release # Porte finale (100% fr_complete)
```

**Où nous sommes:** Étape 4 terminée. Nous attendons l'étape 5.

---

## Champs Traduits par Cartouche

Chaque cartouche MAESTRO contient ces champs bilingues (exemple: s3q01):

| Champ | Type | Exemple EN | Notes |
|---|---|---|---|
| `question_title` | string | "Statistical Distribution (S3 Q01)" | Titre pour affichage |
| `problem_text` | string avec KaTeX | "Given the following statistical distribution..." | Énoncé du problème, peut contenir $$ |
| `strategy_overview` | string | "We must check which statement is true..." | Vue d'ensemble de la stratégie |
| `study_tip` | string | "Check each statement carefully..." | Conseil pédagogique |
| `concept_tag` | string | "Data analysis and interpretation" | Tag disciplinaire |
| `solution_path[0..n]` | array of strings | "Step 1: Identify the mode..." | Chaque étape de la solution (36+ étapes total) |
| `concepts[*].description` | string | "understands which statistic describes center" | Description du concept |
| `concepts[*].misconceptions.{key}` | string | "mistaken belief: mode equals median always" | Texte de correction associé à une conception erronée |
| `conversation_anchors.intro_hook` | string | "Welcome! Let's examine this data..." | Accroche d'introduction |
| `conversation_anchors.novice_scaffold.opening` | string | "Let me simplify..." | Échafaudage pour apprenant |
| `engagement_response.choices[0..2]` | array of strings | "I understand it's frustrating..." | Réponses aux demandes de skip/ennui |
| `final_reflection[0..n]` | array of strings | "What was most surprising?" | Questions de réflexion post-maîtrise |

**Non traduits comme phrases simples:**
- `question_id` (identifiant technique)
- `final_answer` (A/B/C/D ou valeur numérique)
- `evidence_keywords` (traités comme tableaux par locale `{en: [...], fr: [...]}`, pas comme phrases)
- SVG `<text>` nodes (à vérifier visuellement; ils ne sont pas couverts par une simple traduction de phrase)

---

## Qualité de la Traduction Automatisée

### Méthodologie
Traductions générées par plusieurs passes automatisées avec instructions spécialisées:
- Langue cible: **Français québécois (fr-CA)** — pas France, pas acadien
- Convention: virgule décimale (15,6 non 15.6), guillemets « »
- Termes mathématiques: alignement sur curriculum CST québécois
- Contexte: énoncés de problèmes, pas documents génériques

### Provenance mesurée

| Source | Entrées de provenance |
|---|---:|
| `llm:deepseek:deepseek-v4-pro` | 2074 |
| `hermes` | 262 |
| `codex-draft` | 132 |
| `llm:hermes-deepseek-chat` | 60 |
| `llm:deepseek-chat` | 56 |

Total: 2584 entrées de provenance, 0 entrée `reviewed:true`.

Les entrées `llm:deepseek:deepseek-v4-pro` restent dans les cartouches comme historique de traduction. Elles ne doivent pas être reproduites: la règle active impose `deepseek-v4-flash` uniquement pour les futures traductions DeepSeek directes.

### Vérifications Automatisées Effectuées
✅ **Audit strict (audit.js --strict):**
- Tous les champs EN ont un équivalent FR ≠ vide
- Pas de guillemets curvilignes mal formés
- Provenance enregistrée pour chaque feuille
- Résultat: 47/47 PASS, 0 problèmes structurels

❌ **PAS ENCORE VÉRIFIÉ:**
- Authenticité/idiomaticité québécoise (réviseur humain requis)
- Conformité aux conventions de l'examen CST original
- Termes spécialisés (ex: « trigonométrie » vs « goniométrie »)
- Longueurs de chaînes (certains SVG peuvent se casser si FR > EN)
- Gate simulateur en français après révision humaine

---

## Charge de Travail Estimée pour Révision

**Par cartouche:** ~8–12 minutes
- Lire l'énoncé EN + FR côte à côte
- Vérifier jargon mathématique + conventions fr-CA
- Marquer `reviewed: true` dans `i18n.translation_provenance` pour chaque champ
- Noter anomalies (termes, longueurs, ambiguïtés)

**Total estimé:** 47 cartouches × 10 min moy = **7–8 heures** (reviseur à rythme normal)

**Ressources disponibles:** Gabarits JSON fournis; script de mise à jour fourni.

---

## Prochaines Étapes

### Pour le Réviseur Humain
1. **Reçoit:** Accès en lecture à `data/cartridges/sec3/` et `sec4/`
2. **Utilise:** Formulaire de validation (fourni séparément; cf. [survey-fr-reviewer-2026-06-07.md](survey-fr-reviewer-2026-06-07.md))
3. **Marque:** `reviewed: true` dans chaque cartouche examinée
4. **Retourne:** Formulaire rempli + notes d'anomalies

### Pour l'Équipe Technique
1. Récupère cartouches marquées `reviewed: true`
2. Exécute `node scripts/i18n/audit.js --release` (tous les cartouches doivent avoir `fr_complete: true`)
3. Prépare la release bilingue selon le processus SemVer
4. Crée et pousse uniquement le tag de release prévu après validation complète

---

## Fichiers de Référence

| Fichier | Rôle |
|---|---|
| `data/cartridges/sec3/*_*.json` | 20 cartouches pédagogiques Sec 3 |
| `data/cartridges/sec4/*_*.json` | 27 cartouches pédagogiques Sec 4 |
| `scripts/i18n/audit.js` | Outil de validation (lecture seule pour réviseur) |
| `lib/i18n.js` | Resolvers de locale (contexte technique) |
| `docs/planning/i18n-bilingual-en-fr.md` | Spécification complète (technique) |

---

## Questions?

- **Contacter:** M4pro (responsable technique)
- **Processus:** Cf. [survey-fr-reviewer-2026-06-07.md](survey-fr-reviewer-2026-06-07.md) pour questionnaire structuré

---

**Signé:** Audit automatisé + rapport humain
**Date:** 7 juin 2026 — v6.5.1
