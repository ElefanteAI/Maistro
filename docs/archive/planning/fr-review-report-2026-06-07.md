# Rapport de Révision — Traduction Française MAESTRO v6.5.1

> **Status**: draft — 2026-06-07; factual audit corrections applied 2026-06-08
> **Audience**: réviseur fr-CA, responsable contenu, mainteneur MAESTRO
> **Loading model**: browse-first
> **Verification path**: `node scripts/i18n/audit.js --strict`; provenance inspectée dans `data/cartridges/sec*/`; release gate par `node scripts/i18n/audit.js --strict --release`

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
6. [SCRIPT] node scripts/i18n/audit.js --strict --release # Porte finale (audit strict + 100% fr_complete)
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

### Résumé du Triage IA — 2026-06-19

**Couverture:** 237 champs bilingues ciblés dans 11 cartouches Sec 4 (`s4q05`, `s4q07`, `s4q08`, `s4q13`, `s4q17`, `s4q18`, `s4q20`, `s4q21`, `s4q22`, `s4q23`, `s4q24`).

**Usage IA total:** 28 480 tokens DeepSeek `deepseek-v4-flash`.

**Résultat global:** 0 problème bloquant confirmé.

**Corrections appliquées:** 4 corrections mineures de style/formulation, toutes avec `reviewed:false` conservé:
- `s4q18`: phrase de célébration rendue plus naturelle.
- `s4q05`: deux occurrences de « ne sont pas zéro » corrigées en « ne sont pas égaux à zéro ».
- `s4q13`: même correction de formulation.

**Leçon de processus:** ne pas appliquer directement les suggestions IA. Chaque remarque doit être vérifiée contre le champ exact et le raisonnement mathématique avant modification.

### Vérification IA Ciblée — 2026-06-19

**Portée:** 46 champs bilingues à risque élevé dans les cartouches Sec 4 géométrie `s4q17` et `s4q18`:
- énoncés, formules, conseils d'étude;
- descriptions/formula explanations des concepts récemment corrigés;
- messages de misconceptions liés aux angles, sinus, hauteurs et aires.

**Modèle utilisé:** DeepSeek `deepseek-v4-flash`, thinking désactivé.

**Usage mesuré:** 15 921 caractères d'entrée; 5 731 prompt tokens; 207 completion tokens; 5 938 tokens total.

**Résultat IA:** `pass_with_minor_issues`
- 0 problème bloquant.
- 42 champs sans problème signalé.
- 1 problème mineur de style: `s4q18.concepts.compares_totals.auto_celebrate` utilise « Résolution multi-triangle épique! », jugé un peu moins naturel pour un contexte scolaire québécois. Suggestion IA: « Belle résolution multi-triangle! ».

**Décision:** après continuation autorisée, seule la correction stylistique mineure a été appliquée dans `s4q18.concepts.compares_totals.auto_celebrate.fr`: « Belle résolution multi-triangle! ». Aucun `reviewed:true` ni `fr_complete:true` ajouté. Cette vérification est une aide de triage, pas un remplacement de la révision humaine.

### Vérification IA Ciblée — 2026-06-19 — S4Q07/S4Q23

**Portée:** 38 champs bilingues à risque élevé dans:
- `s4q07` — inéquation quadratique, signes `≥`, racines, intervalles et choix de réponse;
- `s4q23` — tableau de billes, couleurs, points, système d'équations et interprétation finale.

**Modèle utilisé:** DeepSeek `deepseek-v4-flash`, thinking désactivé.

**Usage mesuré:** 13 549 caractères d'entrée; 4 612 prompt tokens; 448 completion tokens; 5 060 tokens total.

**Résultat IA brut:** `pass_with_minor_issues`, 0 problème bloquant.

**Vérification locale des remarques IA:**
- `s4q07.problem_text`: faux positif. L'option D française conserve bien `D) ]-∞, -½] ∪ [2, +∞[`.
- `s4q23.concepts.sets_up_system.formula_explanation`: pas une erreur de traduction. Le `24` correspond à `72 - 4×12`; EN et FR ont le même raccourci pédagogique.
- `s4q23.concepts.solves_for_ismael.formula_explanation`: pas une erreur de traduction. `4(32) + 2(12)` signifie 4 billes jaunes à 32 points et 2 billes rouges à 12 points; EN et FR correspondent.

**Décision:** aucune correction appliquée pour ce second lot. Leçon de processus: les suggestions IA doivent être vérifiées contre les champs exacts avant toute modification, car le modèle peut confondre une notation compacte avec une erreur.

### Vérification IA Ciblée — 2026-06-19 — S4Q05/S4Q13/S4Q24

**Portée:** 68 champs bilingues à risque élevé dans:
- `s4q05` — multiplication d'expressions rationnelles, signes de facteurs, annulation;
- `s4q13` — division d'expressions rationnelles, inversion de la deuxième fraction, dénominateur final;
- `s4q24` — factorisation, annulation dans `A × B`, résolution de l'équation.

**Modèle utilisé:** DeepSeek `deepseek-v4-flash`, thinking désactivé.

**Usage mesuré:** 20 123 caractères d'entrée; 7 821 prompt tokens; 369 completion tokens; 8 190 tokens total.

**Résultat IA:** `pass_with_minor_issues`, 0 problème bloquant.

**Corrections appliquées après vérification locale:**
- `s4q05.problem_text.fr`: « ne sont pas zéro » → « ne sont pas égaux à zéro ».
- `s4q05.conversation_anchors.clarification_responses.restrictions.fr`: même correction de formulation.
- `s4q13.problem_text.fr`: même correction de formulation.

**Correction non appliquée:** la remarque sur « enlever les carrés » dans `s4q05` a été classée non bloquante et acceptable comme conseil de tutorat.

**Validation après correction:** `node scripts/i18n/audit.js --strict`, `node scripts/check_keyword_matching.js`, et `git diff --check` passent.

### Vérification IA Ciblée — 2026-06-19 — S4Q08/S4Q20/S4Q21/S4Q22

**Portée:** 85 champs bilingues à risque élevé dans:
- `s4q08` — corrélation linéaire, direction, force et choix de réponse;
- `s4q20` — système aire/périmètre, dimensions du rectangle extérieur, lignes internes vs contour, couples solutions;
- `s4q21` — figures équivalentes, périmètre, rejet des longueurs négatives, dimension manquante;
- `s4q22` — factorisation de l'aire, soustraction de 6 aux dimensions, expression du périmètre.

**Modèle utilisé:** DeepSeek `deepseek-v4-flash`, thinking désactivé.

**Usage mesuré:** 28 061 caractères d'entrée; 9 242 prompt tokens; 50 completion tokens; 9 292 tokens total.

**Résultat IA:** `pass`
- 0 problème bloquant.
- 0 problème mineur.
- Aucune correction appliquée.

**Décision:** les surfaces vérifiées ne nécessitent pas de triage IA supplémentaire avant révision humaine.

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
2. Exécute `node scripts/i18n/audit.js --strict --release` (tous les cartouches doivent avoir `fr_complete: true`)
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
