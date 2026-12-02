import { App, TFile, TFolder, normalizePath } from "obsidian";
import { HealthMedsSettings, Medication } from "../types";

export class ShoppingListSync {
	app: App;
	settings: HealthMedsSettings;

	constructor(app: App, settings: HealthMedsSettings) {
		this.app = app;
		this.settings = settings;
	}

	private formatTimestamp(): string {
		const now = new Date();
		const yyyy = now.getFullYear();
		const mm = String(now.getMonth() + 1).padStart(2, "0");
		const dd = String(now.getDate()).padStart(2, "0");
		const hh = String(now.getHours()).padStart(2, "0");
		const min = String(now.getMinutes()).padStart(2, "0");
		return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
	}

	private async ensureFolderExists(folderPath: string): Promise<void> {
		const normalized = normalizePath(folderPath);
		const existing = this.app.vault.getAbstractFileByPath(normalized);
		if (!existing) {
			await this.app.vault.createFolder(normalized);
		} else if (!(existing instanceof TFolder)) {
			throw new Error(`Path ${normalized} exists and is not a folder.`);
		}
	}

	getShoppingListPath(): string {
		return normalizePath(
			`${this.settings.storageFolder}/${this.settings.shoppingListFilename}`
		);
	}

	async syncShoppingList(allMedications: Medication[]): Promise<TFile> {
		await this.ensureFolderExists(this.settings.storageFolder);
		const targetPath = this.getShoppingListPath();
		const currency = this.settings.currencySymbol;

		const itemsToBuy = allMedications.filter(
			(m) => m.status === "Active" && m.toBuy
		);

		let grandTotal = 0;
		const rows: string[] = [];

		for (const med of itemsToBuy) {
			const qty = med.buyQuantity > 0 ? med.buyQuantity : 1;
			const subtotal = qty * med.unitPrice;
			grandTotal += subtotal;

			const medLabel = med.brandName
				? `**${med.genericName}** *(${med.brandName})*`
				: `**${med.genericName}**`;
			const dosageText = med.dosage || "—";
			const qtyText = `${qty} ${med.unitType}${qty > 1 && !med.unitType.endsWith("s") ? "s" : ""}`;
			const unitPriceText = `${currency}${med.unitPrice.toFixed(2)}`;
			const subtotalText = `${currency}${subtotal.toFixed(2)}`;
			const batchText = med.pendingBatch ? `\`${med.pendingBatch}\`` : "—";

			rows.push(
				`| ${medLabel} | ${dosageText} | ${qtyText} | ${unitPriceText} | ${subtotalText} | ${batchText} |`
			);
		}

		const lines: string[] = [
			"---",
			"Notebook:",
			`  - ${this.settings.notebookName}`,
			"section: ShoppingList",
			`updated: ${this.formatTimestamp()}`,
			"---",
			"",
			"# Medications to Buy",
			"",
		];

		if (rows.length === 0) {
			lines.push("*No medications currently queued for purchase.*");
		} else {
			lines.push(
				"| Medication | Dosage | Qty | Unit Price | Subtotal | Batch # |",
				"| :--- | :--- | :---: | :---: | :---: | :---: |",
				...rows,
				`| | | | **GRAND TOTAL** | **${currency}${grandTotal.toFixed(2)}** | |`
			);
		}

		lines.push("");
		const content = lines.join("\n");

		const existingFile = this.app.vault.getAbstractFileByPath(targetPath);
		if (existingFile instanceof TFile) {
			await this.app.vault.modify(existingFile, content);
			return existingFile;
		} else {
			return await this.app.vault.create(targetPath, content);
		}
	}
}
