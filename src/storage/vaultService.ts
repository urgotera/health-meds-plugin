import { App, TFile, TFolder, normalizePath } from "obsidian";
import {
	DoctorVisit,
	HealthMedsSettings,
	MedStatus,
	Medication,
	Receipt,
} from "../types";
import { ShoppingListSync } from "./shoppingListSync";

export class VaultService {
	app: App;
	settings: HealthMedsSettings;
	shoppingListSync: ShoppingListSync;

	constructor(app: App, settings: HealthMedsSettings) {
		this.app = app;
		this.settings = settings;
		this.shoppingListSync = new ShoppingListSync(app, settings);
	}

	updateSettings(settings: HealthMedsSettings): void {
		this.settings = settings;
		this.shoppingListSync.settings = settings;
	}

	private matchesNotebook(nbProp: unknown): boolean {
		const target = this.settings.notebookName.toLowerCase();
		if (typeof nbProp === "string") {
			return nbProp.toLowerCase() === target;
		}
		if (Array.isArray(nbProp)) {
			return nbProp.some(
				(item) => typeof item === "string" && item.toLowerCase() === target
			);
		}
		return false;
	}

	private matchesSection(secProp: unknown, expectedSection: string): boolean {
		const target = expectedSection.toLowerCase();
		if (typeof secProp === "string") {
			return secProp.toLowerCase() === target;
		}
		if (Array.isArray(secProp)) {
			return secProp.some(
				(item) => typeof item === "string" && item.toLowerCase() === target
			);
		}
		return false;
	}

	toWikiLink(filePath: string): string {
		const file = this.app.vault.getAbstractFileByPath(filePath);
		const base = file instanceof TFile ? file.basename : filePath.replace(/\.md$/i, "");
		return `[[${base}]]`;
	}

	stripWikiLink(raw: string): string {
		return raw.replace(/^\!?\[\[/, "").replace(/\]\]$/, "").trim();
	}

	generateBatchCode(): string {
		const now = new Date();
		const yy = String(now.getFullYear()).slice(-2);
		const mm = String(now.getMonth() + 1).padStart(2, "0");
		const dd = String(now.getDate()).padStart(2, "0");
		return `B-${yy}${mm}${dd}`;
	}

	getMedications(): Medication[] {
		const folderPrefix = normalizePath(this.settings.storageFolder);
		const files = this.app.vault.getMarkdownFiles();
		const meds: Medication[] = [];

		for (const file of files) {
			if (!file.path.startsWith(folderPrefix + "/") && file.path !== folderPrefix) {
				continue;
			}
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = cache?.frontmatter;
			if (!fm) continue;

			if (!this.matchesNotebook(fm.Notebook) || !this.matchesSection(fm.section, "Medications")) {
				continue;
			}

			const status: MedStatus =
				fm.status === "Discontinued" ? "Discontinued" : "Active";

			meds.push({
				filePath: file.path,
				genericName: String(fm.generic_name ?? file.basename),
				brandName: String(fm.brand_name ?? ""),
				dosage: String(fm.dosage ?? ""),
				purpose: String(fm.purpose ?? ""),
				unitPrice: Number(fm.unit_price ?? 0) || 0,
				unitType: String(fm.unit_type ?? "tablet"),
				status,
				toBuy: Boolean(fm.to_buy),
				buyQuantity: Number(fm.buy_quantity ?? 1) || 1,
				pendingBatch: String(fm.pending_batch ?? ""),
				currentBatch: String(fm.current_batch ?? ""),
				nextBatch: String(fm.next_batch ?? ""),
			});
		}

		return meds.sort((a, b) => a.genericName.localeCompare(b.genericName));
	}

	getReceipts(): Receipt[] {
		const folderPrefix = normalizePath(this.settings.storageFolder);
		const files = this.app.vault.getMarkdownFiles();
		const receipts: Receipt[] = [];

		for (const file of files) {
			if (!file.path.startsWith(folderPrefix + "/") && file.path !== folderPrefix) {
				continue;
			}
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = cache?.frontmatter;
			if (!fm) continue;

			if (!this.matchesNotebook(fm.Notebook) || !this.matchesSection(fm.section, "Receipts")) {
				continue;
			}

			const rawMeds = Array.isArray(fm.medications) ? fm.medications : [];
			const rawBatches = Array.isArray(fm.batch_numbers) ? fm.batch_numbers : [];
			const rawImg = typeof fm.receipt_image === "string" ? fm.receipt_image : "";

			receipts.push({
				filePath: file.path,
				date: String(fm.date ?? ""),
				pharmacy: String(fm.pharmacy ?? file.basename),
				totalAmount: Number(fm.total_amount ?? 0) || 0,
				medications: rawMeds.map((m: unknown) => String(m)),
				batchNumbers: rawBatches.map((b: unknown) => String(b)),
				imageLink: this.stripWikiLink(rawImg),
			});
		}

		return receipts.sort((a, b) => b.date.localeCompare(a.date));
	}

	getVisits(): DoctorVisit[] {
		const folderPrefix = normalizePath(this.settings.storageFolder);
		const files = this.app.vault.getMarkdownFiles();
		const visits: DoctorVisit[] = [];

		for (const file of files) {
			if (!file.path.startsWith(folderPrefix + "/") && file.path !== folderPrefix) {
				continue;
			}
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = cache?.frontmatter;
			if (!fm) continue;

			if (!this.matchesNotebook(fm.Notebook) || !this.matchesSection(fm.section, "Visits")) {
				continue;
			}

			const rawMeds = Array.isArray(fm.medications) ? fm.medications : [];

			visits.push({
				filePath: file.path,
				date: String(fm.date ?? ""),
				doctor: String(fm.doctor ?? ""),
				facility: String(fm.facility ?? ""),
				diagnosis: String(fm.diagnosis ?? ""),
				medications: rawMeds.map((m: unknown) => String(m)),
			});
		}

		return visits.sort((a, b) => b.date.localeCompare(a.date));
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

	private sanitizeFilename(name: string): string {
		return name.replace(/[\\/:*?"<>|]/g, "-").trim();
	}

	async saveAttachmentImage(filename: string, data: ArrayBuffer): Promise<TFile> {
		await this.ensureFolderExists(this.settings.storageFolder);
		const safeName = this.sanitizeFilename(filename);
		let targetPath = normalizePath(`${this.settings.storageFolder}/${safeName}`);
		let counter = 1;
		while (this.app.vault.getAbstractFileByPath(targetPath)) {
			const dotIdx = safeName.lastIndexOf(".");
			const base = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
			const ext = dotIdx > 0 ? safeName.slice(dotIdx) : "";
			targetPath = normalizePath(
				`${this.settings.storageFolder}/${base}-${counter}${ext}`
			);
			counter++;
		}
		return await this.app.vault.createBinary(targetPath, data);
	}

	async syncShoppingListNow(): Promise<TFile> {
		await new Promise((resolve) => setTimeout(resolve, 120));
		const meds = this.getMedications();
		return await this.shoppingListSync.syncShoppingList(meds);
	}

	async saveMedication(
		med: Omit<Medication, "filePath">,
		existingFilePath?: string,
		notesBody?: string
	): Promise<TFile> {
		await this.ensureFolderExists(this.settings.storageFolder);

		if (existingFilePath) {
			const existingFile = this.app.vault.getAbstractFileByPath(existingFilePath);
			if (existingFile instanceof TFile) {
				await this.app.fileManager.processFrontMatter(existingFile, (fm) => {
					fm.Notebook = [this.settings.notebookName];
					fm.section = "Medications";
					fm.generic_name = med.genericName;
					fm.brand_name = med.brandName;
					fm.dosage = med.dosage;
					fm.purpose = med.purpose;
					fm.unit_price = med.unitPrice;
					fm.unit_type = med.unitType;
					fm.status = med.status;
					fm.to_buy = med.toBuy;
					fm.buy_quantity = med.buyQuantity;
					fm.pending_batch = med.pendingBatch;
					fm.current_batch = med.currentBatch;
					fm.next_batch = med.nextBatch;
				});
				await this.syncShoppingListNow();
				return existingFile;
			}
		}

		const safeBase = this.sanitizeFilename(
			med.brandName ? `${med.genericName} (${med.brandName})` : med.genericName
		);
		let targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase}.md`);
		let counter = 1;
		while (this.app.vault.getAbstractFileByPath(targetPath)) {
			targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase} ${counter}.md`);
			counter++;
		}

		const initialContent = `---\nNotebook:\n  - ${this.settings.notebookName}\nsection: Medications\n---\n\n${notesBody ? notesBody.trim() + "\n" : ""}`;
		const createdFile = await this.app.vault.create(targetPath, initialContent);

		await this.app.fileManager.processFrontMatter(createdFile, (fm) => {
			fm.Notebook = [this.settings.notebookName];
			fm.section = "Medications";
			fm.generic_name = med.genericName;
			fm.brand_name = med.brandName;
			fm.dosage = med.dosage;
			fm.purpose = med.purpose;
			fm.unit_price = med.unitPrice;
			fm.unit_type = med.unitType;
			fm.status = med.status;
			fm.to_buy = med.toBuy;
			fm.buy_quantity = med.buyQuantity;
			fm.pending_batch = med.pendingBatch;
			fm.current_batch = med.currentBatch;
			fm.next_batch = med.nextBatch;
		});

		await this.syncShoppingListNow();
		return createdFile;
	}

	async saveReceipt(
		receipt: Omit<Receipt, "filePath">,
		existingFilePath?: string
	): Promise<TFile> {
		await this.ensureFolderExists(this.settings.storageFolder);

		const imageWiki = receipt.imageLink ? `[[${receipt.imageLink}]]` : "";

		if (existingFilePath) {
			const existingFile = this.app.vault.getAbstractFileByPath(existingFilePath);
			if (existingFile instanceof TFile) {
				await this.app.fileManager.processFrontMatter(existingFile, (fm) => {
					fm.Notebook = [this.settings.notebookName];
					fm.section = "Receipts";
					fm.date = receipt.date;
					fm.pharmacy = receipt.pharmacy;
					fm.total_amount = receipt.totalAmount;
					fm.medications = receipt.medications;
					fm.batch_numbers = receipt.batchNumbers;
					fm.receipt_image = imageWiki;
				});
				return existingFile;
			}
		}

		const safeBase = this.sanitizeFilename(
			`Receipt ${receipt.date} ${receipt.pharmacy}`
		);
		let targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase}.md`);
		let counter = 1;
		while (this.app.vault.getAbstractFileByPath(targetPath)) {
			targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase} ${counter}.md`);
			counter++;
		}

		const embedBlock = receipt.imageLink ? `\n![[${receipt.imageLink}]]\n` : "";
		const initialContent = `---\nNotebook:\n  - ${this.settings.notebookName}\nsection: Receipts\n---\n${embedBlock}`;
		const createdFile = await this.app.vault.create(targetPath, initialContent);

		await this.app.fileManager.processFrontMatter(createdFile, (fm) => {
			fm.Notebook = [this.settings.notebookName];
			fm.section = "Receipts";
			fm.date = receipt.date;
			fm.pharmacy = receipt.pharmacy;
			fm.total_amount = receipt.totalAmount;
			fm.medications = receipt.medications;
			fm.batch_numbers = receipt.batchNumbers;
			fm.receipt_image = imageWiki;
		});

		return createdFile;
	}

	async saveVisit(
		visit: Omit<DoctorVisit, "filePath">,
		existingFilePath?: string,
		notesBody?: string
	): Promise<TFile> {
		await this.ensureFolderExists(this.settings.storageFolder);

		if (existingFilePath) {
			const existingFile = this.app.vault.getAbstractFileByPath(existingFilePath);
			if (existingFile instanceof TFile) {
				await this.app.fileManager.processFrontMatter(existingFile, (fm) => {
					fm.Notebook = [this.settings.notebookName];
					fm.section = "Visits";
					fm.date = visit.date;
					fm.doctor = visit.doctor;
					fm.facility = visit.facility;
					fm.diagnosis = visit.diagnosis;
					fm.medications = visit.medications;
				});
				return existingFile;
			}
		}

		const label = visit.doctor || visit.facility || "Consultation";
		const safeBase = this.sanitizeFilename(`Visit ${visit.date} ${label}`);
		let targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase}.md`);
		let counter = 1;
		while (this.app.vault.getAbstractFileByPath(targetPath)) {
			targetPath = normalizePath(`${this.settings.storageFolder}/${safeBase} ${counter}.md`);
			counter++;
		}

		const bodyText = notesBody?.trim()
			? `\n## Consultation Notes\n${notesBody.trim()}\n`
			: "";
		const initialContent = `---\nNotebook:\n  - ${this.settings.notebookName}\nsection: Visits\n---\n${bodyText}`;
		const createdFile = await this.app.vault.create(targetPath, initialContent);

		await this.app.fileManager.processFrontMatter(createdFile, (fm) => {
			fm.Notebook = [this.settings.notebookName];
			fm.section = "Visits";
			fm.date = visit.date;
			fm.doctor = visit.doctor;
			fm.facility = visit.facility;
			fm.diagnosis = visit.diagnosis;
			fm.medications = visit.medications;
		});

		return createdFile;
	}

	async toggleBuyStatus(med: Medication, toBuy: boolean): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(med.filePath);
		if (!(file instanceof TFile)) return;

		await this.app.fileManager.processFrontMatter(file, (fm) => {
			fm.to_buy = toBuy;
			if (toBuy) {
				fm.buy_quantity = med.buyQuantity > 0 ? med.buyQuantity : 1;
				if (!fm.pending_batch) {
					fm.pending_batch = this.generateBatchCode();
				}
			}
		});
		await this.syncShoppingListNow();
	}

	async updateBuyDetails(
		med: Medication,
		quantity: number,
		pendingBatch: string
	): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(med.filePath);
		if (!(file instanceof TFile)) return;

		const safeQty = Math.max(1, Math.floor(quantity) || 1);
		await this.app.fileManager.processFrontMatter(file, (fm) => {
			fm.buy_quantity = safeQty;
			fm.pending_batch = pendingBatch.trim();
		});
		await this.syncShoppingListNow();
	}

	async clearShoppingList(medsToBuy: Medication[]): Promise<void> {
		for (const med of medsToBuy) {
			const file = this.app.vault.getAbstractFileByPath(med.filePath);
			if (file instanceof TFile) {
				await this.app.fileManager.processFrontMatter(file, (fm) => {
					fm.to_buy = false;
				});
			}
		}
		await this.syncShoppingListNow();
	}

	async markShoppingListPurchased(medsToBuy: Medication[]): Promise<void> {
		for (const med of medsToBuy) {
			const file = this.app.vault.getAbstractFileByPath(med.filePath);
			if (file instanceof TFile) {
				const batch = med.pendingBatch || this.generateBatchCode();
				await this.app.fileManager.processFrontMatter(file, (fm) => {
					if (!fm.current_batch) {
						fm.current_batch = batch;
					} else if (!fm.next_batch) {
						fm.next_batch = batch;
					} else {
						fm.current_batch = fm.next_batch;
						fm.next_batch = batch;
					}
					fm.pending_batch = "";
					fm.to_buy = false;
				});
			}
		}
		await this.syncShoppingListNow();
	}

	async setMedicationStatus(med: Medication, status: MedStatus): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(med.filePath);
		if (!(file instanceof TFile)) return;

		await this.app.fileManager.processFrontMatter(file, (fm) => {
			fm.status = status;
			if (status === "Discontinued") {
				fm.to_buy = false;
			}
		});
		await this.syncShoppingListNow();
	}

	async finishCurrentBatch(med: Medication): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(med.filePath);
		if (!(file instanceof TFile)) return;

		await this.app.fileManager.processFrontMatter(file, (fm) => {
			fm.current_batch = med.nextBatch || "";
			fm.next_batch = "";
		});
	}
}
