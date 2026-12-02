import { App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import { Medication, Receipt } from "../types";
import { VaultService } from "../storage/vaultService";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif"];

export class ReceiptModal extends Modal {
	vaultService: VaultService;
	existingReceipt?: Receipt;
	onSaved: () => void;

	constructor(
		app: App,
		vaultService: VaultService,
		onSaved: () => void,
		existingReceipt?: Receipt
	) {
		super(app);
		this.vaultService = vaultService;
		this.onSaved = onSaved;
		this.existingReceipt = existingReceipt;
	}

	private getTodayDate(): string {
		const now = new Date();
		const yyyy = now.getFullYear();
		const mm = String(now.getMonth() + 1).padStart(2, "0");
		const dd = String(now.getDate()).padStart(2, "0");
		return `${yyyy}-${mm}-${dd}`;
	}

	private getVaultImages(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter((f) => IMAGE_EXTENSIONS.includes(f.extension.toLowerCase()))
			.sort((a, b) => b.stat.mtime - a.stat.mtime);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("hm-modal");

		contentEl.createEl("h2", {
			text: this.existingReceipt ? "Edit Medical Receipt" : "Log Medical Receipt",
		});

		const allMeds = this.vaultService.getMedications();
		const queuedMeds = allMeds.filter((m) => m.status === "Active" && m.toBuy);

		// Pre-fill total from Pharmacy List if logging a new receipt and items are queued
		const defaultTotal =
			this.existingReceipt !== undefined
				? String(this.existingReceipt.totalAmount)
				: queuedMeds.length > 0
				? queuedMeds
						.reduce((sum, m) => sum + (m.buyQuantity || 1) * m.unitPrice, 0)
						.toFixed(2)
				: "";

		let date = this.existingReceipt?.date ?? this.getTodayDate();
		let pharmacy = this.existingReceipt?.pharmacy ?? "";
		let totalAmount = defaultTotal;
		let imageLink = this.existingReceipt?.imageLink ?? "";
		let batchInput = this.existingReceipt?.batchNumbers.join(", ") ?? "";

		// Track selected medication note basenames
		const selectedMedLinks = new Set<string>(
			this.existingReceipt?.medications ??
				queuedMeds.map((m) => this.vaultService.toWikiLink(m.filePath))
		);

		if (!this.existingReceipt && queuedMeds.length > 0) {
			const batches = queuedMeds
				.map((m) => m.pendingBatch)
				.filter((b) => Boolean(b));
			batchInput = Array.from(new Set(batches)).join(", ");
		}

		new Setting(contentEl)
			.setName("Purchase date *")
			.addText((text) => {
				text.inputEl.type = "date";
				text.setValue(date).onChange((val) => (date = val));
			});

		new Setting(contentEl)
			.setName("Pharmacy / Store *")
			.setDesc("e.g., Mercury Drug, Watsons, Southstar Drug")
			.addText((text) =>
				text
					.setPlaceholder("Mercury Drug")
					.setValue(pharmacy)
					.onChange((val) => (pharmacy = val.trim()))
			);

		new Setting(contentEl)
			.setName(`Total paid (${this.vaultService.settings.currencySymbol}) *`)
			.addText((text) => {
				text.inputEl.type = "number";
				text.inputEl.step = "0.01";
				text
					.setPlaceholder("640.00")
					.setValue(totalAmount)
					.onChange((val) => (totalAmount = val));
			});

		// Receipt Screenshot Section
		const imageSection = contentEl.createDiv({ cls: "hm-modal-section" });
		imageSection.createEl("h4", { text: "Receipt Screenshot / Photo" });

		const selectedImageLabel = imageSection.createDiv({
			cls: "hm-selected-file-badge",
			text: imageLink ? `Attached: ${imageLink}` : "No receipt image attached yet",
		});

		const imageBtnRow = imageSection.createDiv({ cls: "hm-inline-btn-row" });

		const pickVaultBtn = imageBtnRow.createEl("button", {
			text: "Pick Screenshot from Vault",
			cls: "hm-btn",
		});

		const uploadGalleryBtn = imageBtnRow.createEl("button", {
			text: "Upload from Gallery",
			cls: "hm-btn",
		});

		// Hidden file input for gallery/device upload
		const fileInput = imageSection.createEl("input", {
			type: "file",
			attr: { accept: "image/*" },
		});
		fileInput.style.display = "none";

		uploadGalleryBtn.addEventListener("click", () => {
			fileInput.click();
		});

		fileInput.addEventListener("change", async () => {
			const file = fileInput.files?.[0];
			if (!file) return;
			try {
				const buffer = await file.arrayBuffer();
				const savedFile = await this.vaultService.saveAttachmentImage(
					file.name,
					buffer
				);
				imageLink = savedFile.name;
				selectedImageLabel.setText(`Attached: ${imageLink}`);
				new Notice(`Imported ${savedFile.name}`);
			} catch (err) {
				new Notice("Failed to import image.");
			}
		});

		// Expandable Vault Image Picker
		const pickerBox = imageSection.createDiv({ cls: "hm-image-picker-box" });
		pickerBox.style.display = "none";

		pickVaultBtn.addEventListener("click", () => {
			const isHidden = pickerBox.style.display === "none";
			pickerBox.style.display = isHidden ? "block" : "none";
			if (isHidden) {
				renderVaultImageList("");
			}
		});

		const renderVaultImageList = (filterText: string) => {
			pickerBox.empty();
			const search = pickerBox.createEl("input", {
				type: "search",
				placeholder: "Filter screenshots by filename...",
				cls: "hm-search-input",
				value: filterText,
			});
			search.addEventListener("input", () => {
				renderVaultImageList(search.value);
			});

			const list = pickerBox.createDiv({ cls: "hm-picker-list" });
			const q = filterText.trim().toLowerCase();
			const images = this.getVaultImages()
				.filter((img) => !q || img.path.toLowerCase().includes(q))
				.slice(0, 25);

			if (images.length === 0) {
				list.createDiv({
					text: "No matching images found in vault.",
					cls: "hm-purpose-line",
				});
				return;
			}

			for (const img of images) {
				const row = list.createDiv({ cls: "hm-picker-item" });
				row.createEl("strong", { text: img.name });
				row.createEl("span", {
					text: ` (${img.parent?.path || "/"})`,
					cls: "hm-purpose-line",
				});
				row.addEventListener("click", () => {
					imageLink = img.name;
					selectedImageLabel.setText(`Attached: ${imageLink}`);
					pickerBox.style.display = "none";
				});
			}
		};

		// Batch Numbers Field
		new Setting(contentEl)
			.setName("Batch number(s)")
			.setDesc("Comma-separated batch codes on this receipt (e.g., B-261202)")
			.addText((text) =>
				text
					.setPlaceholder("B-261202")
					.setValue(batchInput)
					.onChange((val) => (batchInput = val))
			);

		// Linked Medications Checklist
		const medsSection = contentEl.createDiv({ cls: "hm-modal-section" });
		medsSection.createEl("h4", { text: "Link Purchased Medications" });

		if (allMeds.length === 0) {
			medsSection.createEl("p", {
				text: "No medications found yet.",
				cls: "hm-purpose-line",
			});
		} else {
			const checkGrid = medsSection.createDiv({ cls: "hm-check-grid" });
			for (const med of allMeds) {
				const wiki = this.vaultService.toWikiLink(med.filePath);
				const label = checkGrid.createEl("label", { cls: "hm-check-item" });
				const cb = label.createEl("input", { type: "checkbox" });
				cb.checked = selectedMedLinks.has(wiki);
				cb.addEventListener("change", () => {
					if (cb.checked) {
						selectedMedLinks.add(wiki);
					} else {
						selectedMedLinks.delete(wiki);
					}
				});
				label.createSpan({
					text: med.brandName
						? `${med.genericName} (${med.brandName})`
						: med.genericName,
				});
			}
		}

		// Footer Buttons
		const footer = contentEl.createDiv({ cls: "hm-modal-footer" });
		const cancelBtn = footer.createEl("button", {
			text: "Cancel",
			cls: "hm-btn",
		});
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = footer.createEl("button", {
			text: this.existingReceipt ? "Save Changes" : "Save Receipt",
			cls: "hm-btn mod-cta",
		});
		saveBtn.addEventListener("click", async () => {
			if (!pharmacy) {
				new Notice("Please enter the pharmacy or store name.");
				return;
			}
			const parsedAmount = parseFloat(totalAmount);
			const batchNumbers = batchInput
				.split(",")
				.map((b) => b.trim())
				.filter((b) => Boolean(b));

			await this.vaultService.saveReceipt(
				{
					date: date || this.getTodayDate(),
					pharmacy,
					totalAmount: isNaN(parsedAmount) ? 0 : parsedAmount,
					medications: Array.from(selectedMedLinks),
					batchNumbers,
					imageLink,
				},
				this.existingReceipt?.filePath
			);

			new Notice(
				this.existingReceipt
					? "Updated medical receipt"
					: `Saved receipt from ${pharmacy}`
			);
			this.close();
			this.onSaved();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
