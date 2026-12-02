import { App, Modal, Notice, Setting } from "obsidian";
import { MedStatus, Medication } from "../types";
import { VaultService } from "../storage/vaultService";

export class MedicationModal extends Modal {
	vaultService: VaultService;
	existingMed?: Medication;
	onSaved: () => void;

	constructor(
		app: App,
		vaultService: VaultService,
		onSaved: () => void,
		existingMed?: Medication
	) {
		super(app);
		this.vaultService = vaultService;
		this.onSaved = onSaved;
		this.existingMed = existingMed;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("hm-modal");

		contentEl.createEl("h2", {
			text: this.existingMed ? "Edit Medication" : "Add Medication",
		});

		let genericName = this.existingMed?.genericName ?? "";
		let brandName = this.existingMed?.brandName ?? "";
		let dosage = this.existingMed?.dosage ?? "";
		let purpose = this.existingMed?.purpose ?? "";
		let unitPrice = this.existingMed ? String(this.existingMed.unitPrice) : "";
		let unitType = this.existingMed?.unitType ?? "tablet";
		let status: MedStatus = this.existingMed?.status ?? "Active";
		let currentBatch = this.existingMed?.currentBatch ?? "";
		let nextBatch = this.existingMed?.nextBatch ?? "";
		let notesBody = "";

		new Setting(contentEl)
			.setName("Generic name *")
			.setDesc("Primary clinical name (e.g., Telmisartan)")
			.addText((text) =>
				text
					.setPlaceholder("Telmisartan")
					.setValue(genericName)
					.onChange((val) => (genericName = val.trim()))
			);

		new Setting(contentEl)
			.setName("Brand name")
			.setDesc("Optional commercial brand (e.g., Micardis)")
			.addText((text) =>
				text
					.setPlaceholder("Micardis")
					.setValue(brandName)
					.onChange((val) => (brandName = val.trim()))
			);

		new Setting(contentEl)
			.setName("Prescribed dosage *")
			.setDesc("Strength and instructions (e.g., 40 mg — 1 tablet once daily)")
			.addText((text) =>
				text
					.setPlaceholder("40 mg — 1 tablet once daily")
					.setValue(dosage)
					.onChange((val) => (dosage = val.trim()))
			);

		new Setting(contentEl)
			.setName("Purpose / Indication")
			.setDesc("What this medicine is prescribed for")
			.addText((text) =>
				text
					.setPlaceholder("Blood pressure control")
					.setValue(purpose)
					.onChange((val) => (purpose = val.trim()))
			);

		new Setting(contentEl)
			.setName(`Unit price (${this.vaultService.settings.currencySymbol})`)
			.setDesc("Price per single tablet, capsule, or box")
			.addText((text) => {
				text.inputEl.type = "number";
				text.inputEl.step = "0.01";
				text
					.setPlaceholder("16.00")
					.setValue(unitPrice)
					.onChange((val) => (unitPrice = val));
			});

		new Setting(contentEl)
			.setName("Unit type")
			.setDesc("e.g., tablet, capsule, box, bottle")
			.addText((text) =>
				text
					.setPlaceholder("tablet")
					.setValue(unitType)
					.onChange((val) => (unitType = val.trim() || "tablet"))
			);

		new Setting(contentEl)
			.setName("Status")
			.addDropdown((drop) =>
				drop
					.addOption("Active", "Active")
					.addOption("Discontinued", "Discontinued")
					.setValue(status)
					.onChange((val) => (status = val as MedStatus))
			);

		new Setting(contentEl)
			.setName("Current batch in use (FIFO)")
			.setDesc("Batch code written on the box you are currently taking")
			.addText((text) =>
				text
					.setPlaceholder("e.g., B-261110")
					.setValue(currentBatch)
					.onChange((val) => (currentBatch = val.trim()))
			);

		new Setting(contentEl)
			.setName("Next reserve batch")
			.setDesc("Newer batch waiting in cabinet until current batch finishes")
			.addText((text) =>
				text
					.setPlaceholder("e.g., B-261202")
					.setValue(nextBatch)
					.onChange((val) => (nextBatch = val.trim()))
			);

		if (!this.existingMed) {
			new Setting(contentEl)
				.setName("Notes (optional)")
				.setDesc("Added to the Markdown note body below frontmatter")
				.addTextArea((area) =>
					area
						.setPlaceholder("Take in the morning with water.")
						.onChange((val) => (notesBody = val))
				);
		}

		const footer = contentEl.createDiv({ cls: "hm-modal-footer" });
		const cancelBtn = footer.createEl("button", {
			text: "Cancel",
			cls: "hm-btn",
		});
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = footer.createEl("button", {
			text: this.existingMed ? "Save Changes" : "Save Medication",
			cls: "hm-btn mod-cta",
		});
		saveBtn.addEventListener("click", async () => {
			if (!genericName) {
				new Notice("Please enter the generic name.");
				return;
			}
			const parsedPrice = parseFloat(unitPrice);
			await this.vaultService.saveMedication(
				{
					genericName,
					brandName,
					dosage,
					purpose,
					unitPrice: isNaN(parsedPrice) ? 0 : parsedPrice,
					unitType: unitType || "tablet",
					status,
					toBuy: status === "Discontinued" ? false : (this.existingMed?.toBuy ?? false),
					buyQuantity: this.existingMed?.buyQuantity ?? 1,
					pendingBatch: this.existingMed?.pendingBatch ?? "",
					currentBatch,
					nextBatch,
				},
				this.existingMed?.filePath,
				notesBody
			);
			new Notice(
				this.existingMed
					? `Updated ${genericName}`
					: `Added ${genericName} to ${this.vaultService.settings.notebookName}`
			);
			this.close();
			this.onSaved();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
