# 💊 Health Meds for Obsidian

![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Android-7c3aed?style=flat-square)
![Obsidian](https://img.shields.io/badge/Obsidian-v1.5.0%2B-483699?style=flat-square)
![TypeScript](https://img.shields.io/badge/Built%20With-TypeScript%20%26%20CSS-3178c6?style=flat-square)
![Storage](https://img.shields.io/badge/Storage-Markdown%20%2B%20YAML-2ea043?style=flat-square)

A touch-friendly, cross-platform **Obsidian plugin** for managing active and discontinued medications, automating pharmacist-ready shopping lists with FIFO batch tracking, archiving medical receipts with attached screenshots, and logging doctor or hospital visits.

Designed and tested for seamless use across **Windows Desktop** and **Android Mobile** (tablets and phones), with a **100% browser-based GitHub Actions build pipeline** requiring zero local terminal or desktop compilation.

---

## ✨ Key Features

### 1. Master Medication List & FIFO Batch Queue
* **Active vs. Discontinued Filtering:** Keep current prescriptions front and center while archiving inactive medications without clutter.
* **Structured Medication Profiles:** Store **Generic Name**, **Brand Name**, **Prescribed Dosage**, **Indication/Purpose**, **Unit Price (`₱`)**, and **Unit Type** (`tablet`, `capsule`, `box`, etc.).
* **FIFO Batch Rotation:** Track which box or blister pack is currently **In Use** (`current_batch`) and which reserve pack is **Next** (`next_batch`). Tap **Finish Batch** on any card to automatically promote your reserve batch to active use.

### 2. Automated Pharmacy Shopping List (`Meds to Buy.md`)
* **One-Tap Restock Queue:** Toggle **+ Add to Buy** on any active medication to assign a date-stamped batch code (`B-YYMMDD`) and add it to your **Pharmacy List** tab.
* **Live Cost Calculations:** Adjust purchase quantities (`−` / `+`) and view line subtotals alongside an **Estimated Pharmacy Total**.
* **Pharmacist Counter View:** Automatically generates and updates `Meds to Buy.md` as a clean, distraction-free Markdown table built for quick reading at the pharmacy counter.
* **One-Tap Purchase Completion:** Tapping **Mark Purchased** rotates queued batch codes into your active medication cards and clears the shopping list.

### 3. Medical Receipts & Image Attachments
* **Vault-Wide Screenshot Picker:** Search and attach receipt screenshots stored anywhere in your Obsidian vault, sorted with your newest images first.
* **Direct Gallery Upload:** Import receipt photos straight from your Android gallery or Windows file explorer into your vault storage folder.
* **Auto-Fill & Cross-Linking:** Automatically pre-fills totals, batch codes, and linked `[[Medication]]` pills from your active shopping list.

### 4. Doctor & Hospital Visits
* **Consultation Logs:** Record visit dates, doctors, hospitals/clinics, diagnoses, and consultation notes.
* **Clickable Medication Links:** Associate prescribed or reviewed medications with each visit and tap any medication pill on a card to jump directly to its Markdown note.

---

## 🗂️ Vault-Native Storage Architecture

**Health Meds** uses standard **Markdown files + YAML frontmatter** rather than an opaque proprietary database—keeping your medical records human-readable, searchable, and compatible with Dataview and native Obsidian links.

* **Physical Folder:** All generated notes live in `sync/90_Assets/` *(configurable in **Settings → Health Meds**)*.
* **Virtual Folder Routing:** Notes are organized dynamically using two frontmatter properties:
  * `Notebook: [HealthMeds]`
  * `section: Medications | Receipts | Visits | ShoppingList`
* **Non-Destructive Edits:** Updating fields via the plugin dashboard modifies YAML properties cleanly while preserving any personal notes or attachments written below the `---` divider.

### Example Schemas

<details>
<summary><strong>📄 Medication Note (<code>Telmisartan (Micardis).md</code>)</strong></summary>

```yaml
---
Notebook:
  - HealthMeds
section: Medications
generic_name: Telmisartan
brand_name: Micardis
dosage: 40 mg — 1 tablet once daily
purpose: Blood pressure control
unit_price: 16
unit_type: tablet
status: Active
to_buy: true
buy_quantity: 30
pending_batch: B-261202
current_batch: B-261110
next_batch: ""
---

## Notes
Take in the morning with water.
```
</details>

<details>
<summary><strong>🧾 Receipt Note (<code>Receipt 2026-12-02 Mercury Drug.md</code>)</strong></summary>

```yaml
---
Notebook:
  - HealthMeds
section: Receipts
date: 2026-12-02
pharmacy: Mercury Drug
total_amount: 480
medications:
  - "[[Telmisartan (Micardis)]]"
batch_numbers:
  - B-261202
receipt_image: "[[Screenshot_20261202.png]]"
---

![[Screenshot_20261202.png]]
```
</details>

<details>
<summary><strong>🩺 Doctor Visit Note (<code>Visit 2026-12-02 Dr Santos.md</code>)</strong></summary>

```yaml
---
Notebook:
  - HealthMeds
section: Visits
date: 2026-12-02
doctor: Dr. Santos
facility: St. Luke's Medical Center
diagnosis: Routine hypertension follow-up
medications:
  - "[[Telmisartan (Micardis)]]"
---

## Consultation Notes
Blood pressure stable at 120/80. Continue current maintenance dosage.
```
</details>

---

## 🏗️ Repository Structure

```text
health-meds-plugin/
├── .github/workflows/
│   └── build.yml                 # Automated cloud compiler (esbuild → main.js)
├── src/
│   ├── main.ts                   # Plugin lifecycle, ribbon icon, commands, view registration
│   ├── types.ts                  # TypeScript data models & default settings
│   ├── settings.ts               # Plugin settings tab (folder, Notebook property, currency)
│   ├── storage/
│   │   ├── vaultService.ts       # Vault CRUD, YAML frontmatter sync & FIFO batch logic
│   │   └── shoppingListSync.ts   # Live generator for Meds to Buy.md
│   ├── views/
│   │   └── dashboardView.ts      # Responsive 5-tab full-screen dashboard (ItemView)
│   └── modals/
│       ├── medicationModal.ts    # Add/Edit Medication modal
│       ├── receiptModal.ts       # Add/Edit Receipt + vault/gallery image picker
│       └── visitModal.ts         # Add/Edit Doctor & Hospital Visit modal
├── esbuild.config.mjs            # Production bundler configuration
├── manifest.json                 # Obsidian plugin manifest (isDesktopOnly: false)
├── package.json                  # Build scripts and TypeScript/esbuild dependencies
├── styles.css                    # Touch-friendly responsive styling (44px+ tap targets)
└── tsconfig.json                 # TypeScript compiler options
```

---

## 🚀 Installation & Cloud Build Workflow

This repository includes a GitHub Actions workflow that compiles TypeScript into `main.js` automatically in the cloud—no local Node.js installation or terminal required.

1. **Build via GitHub Actions:**
   * Push or commit any change to the `main` branch (or trigger **Build Obsidian Plugin** manually under the **Actions** tab).
   * Open the completed workflow run and download **health-meds-plugin.zip** under **Artifacts**.
2. **Install into Your Obsidian Vault:**
   * Extract `main.js`, `manifest.json`, and `styles.css` from the zip archive.
   * Copy all three files into `<YourVault>/.obsidian/plugins/health-meds/`.
3. **Enable in Obsidian:**
   * Open **Settings → Community plugins**, reload installed plugins, and toggle **Health Meds** **ON**.
   * Tap the **Pill icon** in the left ribbon or run `Health Meds: Open Dashboard` from the Command Palette.

---

## ⚙️ Configuration

Customize defaults anytime under **Settings → Health Meds**:

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Vault storage folder** | `sync/90_Assets` | Physical folder where generated notes and uploaded receipt photos are saved. |
| **Notebook property value** | `HealthMeds` | Value matched in the `Notebook` YAML property for virtual folder routing. |
| **Currency symbol** | `₱` | Prefix displayed for unit prices, line subtotals, and pharmacy totals. |
| **Pharmacist shopping list filename** | `Meds to Buy.md` | Filename of the auto-synced counter shopping list note. |
