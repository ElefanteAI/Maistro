# Formulaire de Révision — Traductions Français Québécois MAESTRO

> **Status**: draft — 2026-06-07; factual audit corrections applied 2026-06-08
> **Audience**: réviseur fr-CA et responsable contenu
> **Loading model**: browse-first / review worksheet
> **Verification path**: comparer le formulaire rempli aux cartouches, marquer `reviewed:true`, puis exécuter `node scripts/i18n/audit.js --strict --release`

**Réviseur:** ________________________
**Date:** ________________________
**Cartouches examinées:** Sec 3 ☐ Sec 4 ☐ Les deux ☐

---

## SECTION A — Validation Générale (Obligatoire pour tous)

### A1. Avez-vous accès à l'ensemble des 47 cartouches?
- ☐ Oui, tous les fichiers .json en `data/cartridges/`
- ☐ Partiellement (précisez lesquels manquent): ________________
- ☐ Non

**Si non, arrêtez ici et contactez le responsable technique.**

---

### A2. Les traductions utilisent-elles le français québécois (fr-CA)?

Lisez 3 exemples aléatoires de `problem_text` en FR. Évaluez:

**Grammaire & vocabulaire:**
- ☐ ✅ Français québécois standard (virgule décimale, guillemets « », constructions QC)
- ☐ ⚠️ Acceptable mais avec 1–2 régionalismes France détectés
- ☐ ❌ Mélange France/QC problématique
- ☐ ❌ Clairement pas du français québécois

**Clarté mathématique:**
- ☐ ✅ Énoncés clairs, sans ambiguïtés
- ☐ ⚠️ Généralement clairs, 1–2 tournures maladroites
- ☐ ❌ Confus ou contradictoire

**Exemple problématique trouvé (si applicable):**
Cartouche: ________________
Texte FR problématique: ________________________________________________
Suggestion: ________________________________________________

---

### A3. Les conventions mathématiques sont-elles correctes pour l'examen CST?

Vérifiez 3–5 exemples de `formulas` ou `solution_path` en FR.

**Symboles & notation:**
- ☐ ✅ Tous les symboles correspondent aux conventions CST (ex: √, %, π, etc.)
- ☐ ⚠️ Quelques divergences mineures (non bloquantes)
- ☐ ❌ Erreurs sérieuses détectées

**Termes mathématiques spécialisés:**
- ☐ ✅ Jargon CST québécois (ex: « discriminant », « fonction exponentielle », « vecteur »)
- ☐ ⚠️ 1–2 termes ambigus ou alternatifs validables
- ☐ ❌ Jargon France utilisé (ex: « calcul » vs « arithmétique »)

**Exemple de problème (si applicable):**
Cartouche: ________________
Terme problématique: ________________
Suggestion: ________________

---

## SECTION B — Qualité Pédagogique (Sample par niveau)

Examinez **au minimum 5 cartouches Sec 3 + 5 cartouches Sec 4** (au choix, ou aléatoires).

### B1. Les échafaudages (`novice_scaffold`) sont-ils appropriés en français?

Exemple: Sec 3 Q02 (Polynomial Expansion)

**Question d'ouverture du tuteur (EN):**
*"Let me simplify this. What's the first step when you expand (4x−1)²?"*

**Traduction FR fournie:**
[Insérer le texte FR de `novice_scaffold.opening`]

**Votre évaluation:**
- ☐ ✅ Traduction fidèle et pédagogiquement efficace
- ☐ ⚠️ Acceptable mais maladroite
- ☐ ❌ Reformuler obligatoire

**Explication (max 100 mots):**
________________________________________________

---

### B2. Les conceptions erronées (`misconceptions`) sont-elles nuancées et réalistes?

Vérifiez les champs `concepts[*].misconceptions.{key}` pour 2–3 cartouches.

**Exemple : Sec 3 Q01 (Statistics)**

Misconception FR (source automatisée):
[Insérer le texte]

**Réalité pédagogique québécoise:**
- ☐ ✅ C'est une erreur commune observée dans les salles CST
- ☐ ⚠️ Plausible mais rarement observée
- ☐ ❌ Irréaliste ou mal exprimée en français

**Observation (max 100 mots):**
________________________________________________

---

### B3. Les ancres de conversation (`conversation_anchors.engagement_response`) sonnent-elles naturelles?

Vérifiez `engagement_response.choices[0..2]` pour 2 cartouches (une Sec 3, une Sec 4).

**Contexte:** L'étudiant dit "C'est ennuyant" ou "Donne-moi juste la réponse". Le tuteur répond:

**Réponse FR fournie par la traduction automatisée:**
[Insérer le texte]

**Authenticité:**
- ☐ ✅ Un tuteur québécois réel dirait quelque chose comme ça
- ☐ ⚠️ Acceptable mais un peu formelle
- ☐ ❌ Maladroite, peu naturelle, ou insensible au contexte

**Remarque (max 100 mots):**
________________________________________________

---

## SECTION C — Anomalies Détectées

### C1. Longueur des chaînes (SVG breakage risk)

**Contexte:** Certains SVG de diagrammes ont des étiquettes. Si la traduction FR est significativement plus longue que EN, le texte peut déborder.

Examinez **au minimum 3 cartouches avec diagrammes** (`diagram_visible: true`):

**Cartouche examinée:** ________________
**Champ:** ________________
**EN (longueur):** ________________
**FR (longueur):** ________________
**Dépassement?** ☐ Oui ☐ Non ☐ Incertain

**Si oui, précisez:**
Texte FR qui déborde: ________________________________________________
Suggestion de compression: ________________________________________________

---

### C2. Autres anomalies

Lors de votre révision, avez-vous repéré:

- ☐ Guillemets curvilignes mal formés (ex: " au lieu de « » )?
- ☐ Caractères spéciaux manquants (ex: ç, é, ê)?
- ☐ Énoncés dupliqués ou répétitifs?
- ☐ Termes incohérents (même concept, vocabulaire différent)?
- ☐ Erreurs d'orthographe ou grammaire?

**Détails (une anomalie par ligne):**

| Cartouche | Champ | Problème | Suggestion |
|---|---|---|---|
| ________________ | ________________ | ________________ | ________________ |
| ________________ | ________________ | ________________ | ________________ |
| ________________ | ________________ | ________________ | ________________ |

---

## SECTION D — Décision Finale

### D1. Cartouches approuvées pour publication

**Je certifie que les cartouches suivantes sont prêtes pour `fr_complete: true`:**

**Sec 3 (cochez):**
- ☐ s3q01 (Statistical Distribution)
- ☐ s3q02 (Polynomial Expansion)
- ☐ s3q03 (Exponent Simplification)
- ☐ s3q04 (Two Triangles)
- ☐ s3q05 (Rectangular Prism)
- ☐ s3q06 (Stratified Sampling)
- ☐ s3q07 (Cone/Sphere Volume)
- ☐ s3q08 (Linear Function)
- ☐ s3q09 (Rectangle Area/Perimeter)
- ☐ s3q10 (Exponent Reduction)
- ☐ s3q11 (Rate of Change)
- ☐ s3q12 (Polynomial Simplification)
- ☐ s3q13 (Weighted Average)
- ☐ s3q14 (Nested Rectangles)
- ☐ s3q15 (Water Tank)
- ☐ s3q16 (Birdhouse)
- ☐ s3q17 (Bus Rental)
- ☐ s3q18 (Algebraic Expressions)
- ☐ s3q19 (Statistical Choices)
- ☐ s3q20 (Trapezoid Park)

**Sec 4 (cochez):**
- ☐ s4q01–s4q27 (les 27 — joindre une liste détaillée des exceptions si nécessaire)

---

### D2. Cartouches nécessitant des révisions

**Cartouches qui nécessitent une relecture avant approbation:**

| ID | Raison | Priorité |
|---|---|---|
| ________________ | ________________ | 🔴 Haute |
| ________________ | ________________ | 🟡 Moyenne |
| ________________ | ________________ | 🟢 Basse |

---

### D3. Recommandation Globale

**Êtes-vous en faveur d'une publication bilingue complète avec les cartouches approuvées?**

- ☐ ✅ **OUI** — Au moins 80% des cartouches approuvés, anomalies mineures seulement
- ☐ ⚠️ **OUI AVEC RÉVISIONS** — 50–80% approuvés; anomalies modérées exigent fixes avant release
- ☐ ❌ **NON** — <50% approuvés; bilan de qualité insuffisant pour production

**Raison (max 150 mots):**
________________________________________________
________________________________________________
________________________________________________

---

## SECTION E — Méta (Non-obligatoire)

### E1. Durée totale de révision
- ⏱️ Heures: ________
- ⏱️ Minutes: ________

### E2. Commentaires supplémentaires
________________________________________________

### E3. Conseils pour futurs cycles (si applicable)
________________________________________________

---

## Signature & Validation

**Réviseur:**
Nom: ________________________
Affiliation/Titre: ________________________
E-mail: ________________________
Téléphone: ________________________

**Signature:** ________________________
**Date:** ________________________

---

**À retourner à:** m4pro@[domain]
**Deadline:** [date convenue]
**Format:** PDF ou formulaire rempli en markdown

---

## Glossaire Rapide

| Terme | Définition |
|---|---|
| `cartouche` | Fichier JSON contenant 1 question CST + tutoring logic |
| `fr_complete` | Champ booléen; `true` = tous les champs FR sont approuvés et prêts pour publication |
| `misconception` | Conception erronée commune; le tuteur la corrige si détectée |
| `novice_scaffold` | Explication simplifiée pour étudiant bloqué |
| `engagement_response` | Réponse du tuteur si l'étudiant demande d'abandonner |
| `reviewed: true` | Marqueur; indique que ce champ a été validé par un humain |

---

**Merci de votre expertise pédagogique!**
